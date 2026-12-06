import { Router } from 'express';
import { pool } from '../../config/database';

const router = Router();

router.get('/db-health', async (_request, response) => {
  try {
    await pool.query('SELECT 1');
    response.status(200).json({ status: 'ok', database: 'connected' });
  } catch {
    // Não registrar detalhes do erro: eles podem conter informações de conexão.
    response.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

export default router;
