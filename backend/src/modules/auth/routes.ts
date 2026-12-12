import { Router } from 'express';
import { createAuth0Authentication, type Auth0ApiConfiguration } from '../../middleware/crudAuthorization';

export function createAuthStatusRouter(
  configuration: Auth0ApiConfiguration,
  isWriteEnabled: () => boolean,
): Router {
  const router = Router();
  const authenticate = createAuth0Authentication(configuration);
  const allowedSubjects = new Set(configuration.allowedSubjects);

  router.get('/session', authenticate, (request, response) => {
    const subject = request.auth?.payload?.sub;
    response.json({
      authenticated: true,
      authorized: isWriteEnabled() && typeof subject === 'string' && allowedSubjects.has(subject),
    });
  });

  return router;
}
