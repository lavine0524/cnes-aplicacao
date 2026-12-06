import { Router } from 'express';
import { pool } from '../../config/database';
import { assertAllowedQueryKeys, sendQueryError } from '../shared/queryParams';

const router = Router();

router.get('/', async (request, response) => {
  try {
    assertAllowedQueryKeys(request.query, []);
    const result = await pool.query(
      `SELECT id_tipo_unidade, descricao
       FROM public.tipo_unidade
       ORDER BY descricao, id_tipo_unidade`,
    );
    response.json({ data: result.rows, total: result.rowCount ?? result.rows.length });
  } catch (error) {
    if (!sendQueryError(response, error)) {
      response.status(500).json({ error: 'Não foi possível consultar os tipos de unidade.' });
    }
  }
});

export default router;
