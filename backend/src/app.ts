import express from 'express';
import {
  auth0ApiConfiguration,
  isCrudEnabled,
  localCrudEnabled,
  productionCrudEnabled,
  validationPreviewCrudEnabled,
} from './config/database';
import competenciasRouter from './modules/competencias/routes';
import dashboardRouter from './modules/dashboard/routes';
import { createAuthStatusRouter } from './modules/auth/routes';
import databaseHealthRouter from './modules/database/healthRoute';
import estabelecimentosRouter from './modules/estabelecimentos/routes';
import localizacoesRouter from './modules/localizacoes/routes';
import registrosMesRouter from './modules/registros-mes/routes';
import tiposUnidadeRouter from './modules/tipos-unidade/routes';

const app = express();
app.disable('x-powered-by');

app.use((_request, response, next) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  if (process.env.NODE_ENV === 'production') {
    response.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

const configuredOrigins = process.env.CORS_ALLOWED_ORIGINS
  ?? 'http://127.0.0.1:5173,http://localhost:5173';
const allowedOrigins = new Set(
  configuredOrigins.split(',').map((origin) => origin.trim()).filter(Boolean),
);

if (allowedOrigins.has('*')) {
  throw new Error('CORS_ALLOWED_ORIGINS deve conter origens explícitas, sem wildcard.');
}

const writeMethodsConfigured = localCrudEnabled || productionCrudEnabled || validationPreviewCrudEnabled;
const authorizationHeadersConfigured = writeMethodsConfigured || Boolean(auth0ApiConfiguration);
const allowedMethods = writeMethodsConfigured
  ? 'GET, POST, PUT, DELETE, OPTIONS'
  : 'GET, OPTIONS';
const allowedRequestMethods = new Set(
  writeMethodsConfigured ? ['GET', 'POST', 'PUT', 'DELETE'] : ['GET'],
);

app.use((request, response, next) => {
  const origin = request.get('Origin');
  if (request.method === 'OPTIONS') {
    const requestedMethod = request.get('Access-Control-Request-Method');
    if (
      !origin
      || !allowedOrigins.has(origin)
      || (requestedMethod && !allowedRequestMethods.has(requestedMethod))
    ) {
      response.sendStatus(403);
      return;
    }
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Access-Control-Allow-Methods', allowedMethods);
    response.setHeader(
      'Access-Control-Allow-Headers',
      authorizationHeadersConfigured ? 'Accept, Content-Type, Authorization' : 'Accept',
    );
    response.vary('Origin');
    response.sendStatus(204);
    return;
  }
  if (origin && allowedOrigins.has(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.vary('Origin');
  }
  next();
});

// Escrita fica bloqueada por padrão. As rotas CRUD passam por uma segunda
// barreira de autenticação/autorização quando o modo de produção é validado.
app.use((request, response, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && !isCrudEnabled()) {
    response.sendStatus(404);
    return;
  }
  next();
});

app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_request, response) => {
  response.status(200).json({ status: 'ok' });
});

app.use('/api/competencias', competenciasRouter);
app.use('/api/dashboard', dashboardRouter);
if (auth0ApiConfiguration) {
  app.use('/api/auth', createAuthStatusRouter(
    auth0ApiConfiguration,
    () => (productionCrudEnabled || validationPreviewCrudEnabled) && isCrudEnabled(),
  ));
}
app.use('/api', databaseHealthRouter);
app.use('/api/estabelecimentos', estabelecimentosRouter);
app.use('/api/localizacoes', localizacoesRouter);
app.use('/api/registros-mes', registrosMesRouter);
app.use('/api/tipos-unidade', tiposUnidadeRouter);

// Evita respostas padrão do Express com stack traces em falhas não tratadas.
app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  const status = typeof error === 'object' && error !== null && 'status' in error
    ? (error as { status?: unknown }).status
    : undefined;
  if (status === 401 || status === 403) {
    response.status(status).json({ error: status === 401 ? 'Autenticação necessária.' : 'Acesso não autorizado.' });
    return;
  }
  response.status(500).json({ error: 'Não foi possível concluir a solicitação.' });
});

export default app;
