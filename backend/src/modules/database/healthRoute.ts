import { Router } from 'express';
import { pool } from '../../config/database';

const router = Router();

router.get('/db-health', async (_request, response) => {
  if (
    process.env.ENABLE_DB_DIAGNOSTICS !== 'true'
    || process.env.NODE_ENV === 'production'
  ) {
    response.sendStatus(404);
    return;
  }

  try {
    const result = await pool.query<{
      currentUser: string;
      currentDatabase: string;
      serverAddress: string | null;
      serverPort: number | null;
    }>(
      'SELECT current_user AS "currentUser", current_database() AS "currentDatabase", inet_server_addr()::text AS "serverAddress", inet_server_port() AS "serverPort"',
    );

    response.status(200).json({
      status: 'ok',
      ...result.rows[0],
    });
  } catch {
    response.status(503).json({ status: 'error' });
  }
});

export default router;