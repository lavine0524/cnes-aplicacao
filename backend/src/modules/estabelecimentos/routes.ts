import { Router } from 'express';
import {
  isCrudEnabled,
  pool,
  crudAuthConfiguration,
  productionCrudEnabled,
  validationPreviewCrudEnabled,
} from '../../config/database';
import { createEstabelecimentosCrudRouter } from './crudRoutes';
import { createAuth0CrudAuthorization } from '../../middleware/crudAuthorization';
import {
  assertAllowedQueryKeys,
  optionalPositiveInteger,
  optionalString,
  positiveInteger,
  sendQueryError,
} from '../shared/queryParams';

const router = Router();
const remoteCrudAuthorization = crudAuthConfiguration
  ? createAuth0CrudAuthorization(crudAuthConfiguration)
  : undefined;

router.get('/', async (request, response) => {
  try {
    assertAllowedQueryKeys(request.query, ['page', 'pageSize', 'cnes', 'municipio', 'uf', 'tipoUnidade']);
    const page = positiveInteger(request.query, 'page', 1, 1_000_000);
    const pageSize = positiveInteger(request.query, 'pageSize', 20, 100);
    const cnes = optionalString(request.query, 'cnes', 7, /^\d+$/);
    const municipio = optionalString(request.query, 'municipio', 7, /^\d+$/);
    const uf = optionalString(request.query, 'uf', 2, /^[A-Za-z]{2}$/)?.toUpperCase();
    const tipoUnidade = optionalPositiveInteger(request.query, 'tipoUnidade', 2_147_483_647);

    const values: Array<string | number> = [];
    const conditions: string[] = [];
    if (cnes !== undefined) {
      values.push(`${cnes}%`);
      conditions.push(`RTRIM(e.id_estabelecimento_cnes) LIKE $${values.length}`);
    }
    if (municipio !== undefined) {
      values.push(municipio);
      conditions.push(`RTRIM(e.id_municipio) = $${values.length}`);
    }
    if (uf !== undefined) {
      values.push(uf);
      conditions.push(`l.sigla_uf = $${values.length}`);
    }
    if (tipoUnidade !== undefined) {
      values.push(tipoUnidade);
      conditions.push(`e.id_tipo_unidade = $${values.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const managedColumn = isCrudEnabled()
      ? `EXISTS (
           SELECT 1
           FROM cnes_app.estabelecimentos_da_aplicacao ea
           WHERE ea.id_estabelecimento_cnes = e.id_estabelecimento_cnes
         ) AS gerenciado_pela_aplicacao`
      : 'NULL::boolean AS gerenciado_pela_aplicacao';
    const countResult = await pool.query(
      `SELECT COUNT(*)::integer AS total
       FROM public.estabelecimento e
       INNER JOIN public.localizacao l ON l.id_municipio = e.id_municipio
       LEFT JOIN public.tipo_unidade t ON t.id_tipo_unidade = e.id_tipo_unidade
       ${where}`,
      values,
    );
    const total = countResult.rows[0]?.total ?? 0;
    const offset = (page - 1) * pageSize;
    const dataValues = [...values, pageSize, offset];
    const limitPosition = dataValues.length - 1;
    const offsetPosition = dataValues.length;
    const result = await pool.query(
      `SELECT
         RTRIM(e.id_estabelecimento_cnes) AS id_estabelecimento_cnes,
         e.tipo_pessoa,
         RTRIM(e.cep) AS cep,
         e.id_tipo_unidade,
         t.descricao AS tipo_unidade,
         e.tipo_turno,
         e.tipo_gestao,
         e.indicador_vinculo_sus,
         RTRIM(e.id_municipio) AS id_municipio,
         l.nome_municipio,
         l.sigla_uf,
         ${managedColumn}
       FROM public.estabelecimento e
       INNER JOIN public.localizacao l ON l.id_municipio = e.id_municipio
       LEFT JOIN public.tipo_unidade t ON t.id_tipo_unidade = e.id_tipo_unidade
       ${where}
       ORDER BY e.id_estabelecimento_cnes
       LIMIT $${limitPosition} OFFSET $${offsetPosition}`,
      dataValues,
    );

    response.json({
      data: result.rows,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    if (!sendQueryError(response, error)) {
      response.status(500).json({ error: 'Não foi possível consultar os estabelecimentos.' });
    }
  }
});

router.use(createEstabelecimentosCrudRouter(
  pool.query.bind(pool),
  isCrudEnabled,
  productionCrudEnabled || validationPreviewCrudEnabled ? remoteCrudAuthorization : undefined,
));

export default router;
