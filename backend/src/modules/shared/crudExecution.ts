import type { RequestHandler, Response, Router } from 'express';
import { CrudValidationError } from './crudContracts';
import { mapSqlStateToHttp } from './postgresErrors';

export type CrudQuery = (
  sql: string,
  values: unknown[],
) => Promise<{ rows: Array<{ result?: unknown }> }>;

export function protectCrudRouter(
  router: Router,
  enabled: boolean | (() => boolean),
  authorization?: RequestHandler,
): void {
  router.use((_request, response, next) => {
    const isEnabled = typeof enabled === 'function' ? enabled() : enabled;
    if (!isEnabled) {
      response.sendStatus(404);
      return;
    }
    next();
  });
  if (authorization) router.use(authorization);
}

export function sendCrudResult(
  response: Response,
  result: { rows: Array<{ result?: unknown }> },
  status: number,
): void {
  response.status(status).json({ data: result.rows[0]?.result ?? null });
}

export function sendCrudError(response: Response, error: unknown): void {
  if (error instanceof CrudValidationError) {
    response.status(400).json({
      error: error.message,
      ...(error.field ? { field: error.field } : {}),
    });
    return;
  }

  const code = typeof error === 'object' && error !== null && 'code' in error
    ? (error as { code?: unknown }).code
    : undefined;
  const mapped = mapSqlStateToHttp(code);
  response.status(mapped.status).json({ error: mapped.message });
}
