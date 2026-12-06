import { Router } from 'express';
import { pool } from '../../config/database';
import { assertAllowedQueryKeys, sendQueryError } from '../shared/queryParams';

const router = Router();

router.get('/', async (request, response) => {
  try {
    assertAllowedQueryKeys(request.query, []);
    const result = await pool.query(
      `SELECT id_data, ano, mes
       FROM public.data_competencia
       ORDER BY ano DESC, mes DESC, id_data DESC`,
    );
    response.json({ data: result.rows, total: result.rowCount ?? result.rows.length });
  } catch (error) {
    if (!sendQueryError(response, error)) {
      response.status(500).json({ error: 'Não foi possível consultar as competências.' });
    }
  }
});

export default router;
