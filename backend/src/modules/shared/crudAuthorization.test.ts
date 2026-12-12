import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import { Router } from 'express';
import {
  createAuth0CrudAuthorization,
  createSubjectAuthorizationMiddleware,
  createSubjectMutationRateLimiter,
} from '../../middleware/crudAuthorization';
import { createEstabelecimentosCrudRouter } from '../estabelecimentos/crudRoutes';
import { createAuthStatusRouter } from '../auth/routes';
import { requestRouter } from './httpTestClient';
import type { CrudQuery } from './crudExecution';

function withPrincipal(subject?: string) {
  const router = Router();
  router.use((request, _response, next) => {
    if (subject) {
      request.auth = { payload: { sub: subject } } as NonNullable<typeof request.auth>;
    }
    next();
  });
  return router;
}

test('autoriza somente subject presente na allowlist e responde 401/403 sem detalhes do token', async () => {
  const createRouter = (subject?: string) => {
    const router = withPrincipal(subject);
    router.use(createSubjectAuthorizationMiddleware(['auth0|approved']));
    router.post('/', (_request, response) => response.sendStatus(204));
    return router;
  };

  const missing = await requestRouter(createRouter(), 'POST', '/');
  assert.equal(missing.status, 401);
  const denied = await requestRouter(createRouter('auth0|other'), 'POST', '/');
  assert.equal(denied.status, 403);
  const allowed = await requestRouter(createRouter('auth0|approved'), 'POST', '/');
  assert.equal(allowed.status, 204);
});

test('middleware Auth0 rejeita escrita sem bearer token sem consultar banco ou revelar detalhes', async () => {
  const router = Router();
  router.post('/', createAuth0CrudAuthorization({
    issuerBaseURL: 'https://tenant.example.auth0.com/',
    audience: 'https://api.example.test',
    allowedSubjects: ['auth0|approved'],
  }), (_request, response) => response.sendStatus(204));

  const response = await requestRouter(router, 'POST', '/');
  assert.equal(response.status, 401);
  assert.deepEqual(response.body, { error: 'Autenticação necessária.' });
});

test('valida assinatura RS256, issuer, audience e allowlist com JWKS local de teste', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const exportedKey = publicKey.export({ format: 'jwk' });
  const jwksServer = createServer((_request, response) => {
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ keys: [{ ...exportedKey, kid: 'local-test-key', alg: 'RS256', use: 'sig' }] }));
  });
  await new Promise<void>((resolve) => jwksServer.listen(0, '127.0.0.1', resolve));
  const address = jwksServer.address();
  assert.ok(address && typeof address !== 'string');
  const issuer = `http://127.0.0.1:${address.port}/`;
  const jwksUri = `${issuer}jwks`;
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: string) => Buffer.from(value).toString('base64url');
  const makeToken = (subject: string, key = privateKey) => {
    const header = encode(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'local-test-key' }));
    const payload = encode(JSON.stringify({
      iss: issuer,
      aud: 'https://api.example.test',
      sub: subject,
      iat: now,
      exp: now + 60,
    }));
    const signingInput = `${header}.${payload}`;
    const signature = sign('RSA-SHA256', Buffer.from(signingInput), key).toString('base64url');
    return `${signingInput}.${signature}`;
  };

  const authConfiguration = {
    issuer,
    jwksUri,
    audience: 'https://api.example.test',
    allowedSubjects: ['auth0|approved'],
  };
  const router = Router();
  router.post('/', createAuth0CrudAuthorization(authConfiguration), (_request, response) => response.sendStatus(204));
  const sessionRouter = createAuthStatusRouter(authConfiguration, () => true);

  try {
    const allowed = await requestRouter(router, 'POST', '/', undefined, {
      headers: { Authorization: `Bearer ${makeToken('auth0|approved')}` },
    });
    assert.equal(allowed.status, 204);
    const sessionAllowed = await requestRouter(sessionRouter, 'GET', '/session', undefined, {
      headers: { Authorization: `Bearer ${makeToken('auth0|approved')}` },
    });
    assert.deepEqual(sessionAllowed.body, { authenticated: true, authorized: true });

    const denied = await requestRouter(router, 'POST', '/', undefined, {
      headers: { Authorization: `Bearer ${makeToken('auth0|other')}` },
    });
    assert.equal(denied.status, 403);
    const sessionDenied = await requestRouter(sessionRouter, 'GET', '/session', undefined, {
      headers: { Authorization: `Bearer ${makeToken('auth0|other')}` },
    });
    assert.deepEqual(sessionDenied.body, { authenticated: true, authorized: false });

    const sessionWriteDisabled = await requestRouter(
      createAuthStatusRouter(authConfiguration, () => false),
      'GET',
      '/session',
      undefined,
      { headers: { Authorization: `Bearer ${makeToken('auth0|approved')}` } },
    );
    assert.deepEqual(sessionWriteDisabled.body, { authenticated: true, authorized: false });

    const invalidSignature = await requestRouter(router, 'POST', '/', undefined, {
      headers: { Authorization: `Bearer ${makeToken('auth0|approved', generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey)}` },
    });
    assert.equal(invalidSignature.status, 401);
  } finally {
    await new Promise<void>((resolve, reject) => jwksServer.close((error) => error ? reject(error) : resolve()));
  }
});

test('limita mutações por subject e responde 429 após exceder o limite', async () => {
  const router = withPrincipal('auth0|approved');
  router.use(createSubjectMutationRateLimiter(2, 60_000));
  router.post('/', (_request, response) => response.sendStatus(204));

  assert.equal((await requestRouter(router, 'POST', '/')).status, 204);
  assert.equal((await requestRouter(router, 'POST', '/')).status, 204);
  const limited = await requestRouter(router, 'POST', '/');
  assert.equal(limited.status, 429);
  assert.deepEqual(limited.body, { error: 'Limite temporário de operações atingido.' });
});

test('rota CRUD não chama o banco quando a identidade autenticada não está autorizada', async () => {
  const calls: string[] = [];
  const query: CrudQuery = async (sql) => {
    calls.push(sql);
    return { rows: [{ result: { created: true } }] };
  };
  const router = withPrincipal('auth0|not-approved');
  router.use(createEstabelecimentosCrudRouter(
    query,
    true,
    createSubjectAuthorizationMiddleware(['auth0|approved']),
  ));

  const response = await requestRouter(router, 'POST', '/', {
    id_estabelecimento_cnes: '9999999',
    id_municipio: '2507507',
  });
  assert.equal(response.status, 403);
  assert.equal(calls.length, 0);
});

test('rota CRUD executa a função parametrizada depois de autenticação e autorização', async () => {
  const calls: string[] = [];
  const query: CrudQuery = async (sql) => {
    calls.push(sql);
    return { rows: [{ result: { created: true } }] };
  };
  const router = withPrincipal('auth0|approved');
  router.use(createEstabelecimentosCrudRouter(
    query,
    true,
    createSubjectAuthorizationMiddleware(['auth0|approved']),
  ));

  const response = await requestRouter(router, 'POST', '/', {
    id_estabelecimento_cnes: '9999999',
    id_municipio: '2507507',
  });
  assert.equal(response.status, 201);
  assert.match(calls[0] ?? '', /SELECT cnes_app\.api_criar_estabelecimento/);
});
