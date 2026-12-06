import { Router } from 'express';
import { pool } from '../../config/database';
import {
  assertAllowedQueryKeys,
  optionalString,
  sendQueryError,
} from '../shared/queryParams';

const router = Router();

router.get('/', async (request, response) => {
  try {
    assertAllowedQueryKeys(request.query, ['municipio', 'uf']);
    const municipio = optionalString(request.query, 'municipio', 7, /^\d+$/);
    const uf = optionalString(request.query, 'uf', 2, /^[A-Za-z]{2}$/)?.toUpperCase();
    const values: string[] = [];
    const conditions: string[] = [];

    if (municipio !== undefined) {
      values.push(municipio);
      conditions.push(`RTRIM(id_municipio) = $${values.length}`);
    }
    if (uf !== undefined) {
      values.push(uf);
      conditions.push(`sigla_uf = $${values.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT RTRIM(id_municipio) AS id_municipio, nome_municipio, sigla_uf
       FROM public.localizacao ${where}
       ORDER BY nome_municipio, sigla_uf, id_municipio`,
      values,
    );
    response.json({ data: result.rows, total: result.rowCount ?? result.rows.length });
  } catch (error) {
    if (!sendQueryError(response, error)) {
      response.status(500).json({ error: 'Não foi possível consultar as localidades.' });
    }
  }
});

export default router;
