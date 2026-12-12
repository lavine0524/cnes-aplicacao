import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { auth } from 'express-oauth2-jwt-bearer';
import { rateLimit } from 'express-rate-limit';

export interface Auth0ApiConfiguration {
  issuerBaseURL?: string;
  issuer?: string;
  jwksUri?: string;
  audience: string;
  allowedSubjects: readonly string[];
}

export function createSubjectAuthorizationMiddleware(
  allowedSubjects: readonly string[],
): RequestHandler {
  const allowed = new Set(allowedSubjects);
  return (request: Request, response: Response, next: NextFunction) => {
    const subject = request.auth?.payload?.sub;
    if (typeof subject !== 'string' || subject.length === 0) {
      response.status(401).json({ error: 'Autenticação necessária.' });
      return;
    }
    if (!allowed.has(subject)) {
      response.status(403).json({ error: 'Usuário sem autorização para esta operação.' });
      return;
    }
    next();
  };
}

export function createSubjectMutationRateLimiter(
  limit = 30,
  windowMs = 60_000,
): RequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (request) => {
      const subject = request.auth?.payload?.sub;
      return typeof subject === 'string' ? `subject:${subject}` : 'subject:missing';
    },
    handler: (_request, response) => {
      response.status(429).json({ error: 'Limite temporário de operações atingido.' });
    },
  });
}

export function createAuth0CrudAuthorization(
  configuration: Auth0ApiConfiguration,
): RequestHandler {
  return createAuthorizedCrudMiddleware(
    createAuth0Authentication(configuration),
    configuration.allowedSubjects,
  );
}

export function createAuth0Authentication(configuration: Auth0ApiConfiguration): RequestHandler {
  const verifyBearerToken = auth(configuration.issuer && configuration.jwksUri
    ? {
        issuer: configuration.issuer,
        jwksUri: configuration.jwksUri,
        audience: configuration.audience,
        tokenSigningAlg: 'RS256',
      }
    : {
        issuerBaseURL: configuration.issuerBaseURL,
        audience: configuration.audience,
        tokenSigningAlg: 'RS256',
      });

  return (request: Request, response: Response, next: NextFunction) => {
    verifyBearerToken(request, response, (error?: unknown) => {
      if (error) {
        // Never relay JWT library messages, headers, token contents, or claims to callers.
        response.status(401).json({ error: 'Autenticação necessária.' });
        return;
      }
      next();
    });
  };
}

function createAuthorizedCrudMiddleware(
  authenticate: RequestHandler,
  allowedSubjects: readonly string[],
): RequestHandler {
  const authorizeSubject = createSubjectAuthorizationMiddleware(allowedSubjects);
  const mutationRateLimit = createSubjectMutationRateLimiter();

  return (request: Request, response: Response, next: NextFunction) => {
    authenticate(request, response, () => {
      authorizeSubject(request, response, (authorizationError?: unknown) => {
        if (authorizationError) {
          next(authorizationError);
          return;
        }
        mutationRateLimit(request, response, next);
      });
    });
  };
}
