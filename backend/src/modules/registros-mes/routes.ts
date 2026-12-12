import { Router } from 'express';
import {
  isCrudEnabled,
  pool,
  crudAuthConfiguration,
  productionCrudEnabled,
  validationPreviewCrudEnabled,
} from '../../config/database';
import { createRegistrosMesCrudRouter } from './crudRoutes';
import { createAuth0CrudAuthorization } from '../../middleware/crudAuthorization';
import {
  assertAllowedQueryKeys,
  optionalPositiveInteger,
  optionalString,
  positiveInteger,
  QueryValidationError,
  sendQueryError,
} from '../shared/queryParams';

const router = Router();
const remoteCrudAuthorization = crudAuthConfiguration
  ? createAuth0CrudAuthorization(crudAuthConfiguration)
  : undefined;

router.get('/', async (request, response) => {
  try {
    assertAllowedQueryKeys(request.query, [
      'page',
      'pageSize',
      'id_data',
      'ano',
      'mes',
      'cnes',
      'municipio',
      'uf',
    ]);

    const page = positiveInteger(request.query, 'page', 1, 1_000_000);
    const pageSize = positiveInteger(request.query, 'pageSize', 20, 100);
    const idData = optionalPositiveInteger(request.query, 'id_data', 2_147_483_647);
    const ano = optionalPositiveInteger(request.query, 'ano', 9_999);
    const mes = optionalPositiveInteger(request.query, 'mes', 12);
    const cnes = optionalString(request.query, 'cnes', 7, /^\d+$/);
    const municipio = optionalString(request.query, 'municipio', 7, /^\d+$/);
    const uf = optionalString(request.query, 'uf', 2, /^[A-Za-z]{2}$/)?.toUpperCase();

    if ((ano === undefined) !== (mes === undefined)) {
      throw new QueryValidationError('Os parâmetros ano e mes devem ser informados juntos.');
    }
    if (idData !== undefined && ano !== undefined) {
      throw new QueryValidationError('Use id_data ou o par ano e mes, não ambos.');
    }

    const values: Array<string | number> = [];
    const conditions: string[] = [];
    if (idData !== undefined) {
      values.push(idData);
      conditions.push(`rm.id_data = $${values.length}`);
    }
    if (ano !== undefined && mes !== undefined) {
      values.push(ano);
      conditions.push(`dc.ano = $${values.length}`);
      values.push(mes);
      conditions.push(`dc.mes = $${values.length}`);
    }
    if (cnes !== undefined) {
      values.push(`${cnes}%`);
      conditions.push(`RTRIM(rm.id_estabelecimento_cnes) LIKE $${values.length}`);
    }
    if (municipio !== undefined) {
      values.push(municipio);
      conditions.push(`RTRIM(e.id_municipio) = $${values.length}`);
    }
    if (uf !== undefined) {
      values.push(uf);
      conditions.push(`l.sigla_uf = $${values.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const managedColumn = isCrudEnabled()
      ? `EXISTS (
           SELECT 1
           FROM cnes_app.registros_da_aplicacao ra
           WHERE ra.id_estabelecimento_cnes = rm.id_estabelecimento_cnes
             AND ra.id_data = rm.id_data
         ) AS gerenciado_pela_aplicacao`
      : 'NULL::boolean AS gerenciado_pela_aplicacao';
    const joins = `
      FROM public.registro_mes rm
      INNER JOIN public.estabelecimento e
        ON e.id_estabelecimento_cnes = rm.id_estabelecimento_cnes
      INNER JOIN public.localizacao l
        ON l.id_municipio = e.id_municipio
      INNER JOIN public.data_competencia dc
        ON dc.id_data = rm.id_data
      LEFT JOIN public.tipo_unidade tu
        ON tu.id_tipo_unidade = e.id_tipo_unidade`;

    const countResult = await pool.query(
      `SELECT COUNT(*)::integer AS total ${joins} ${where}`,
      values,
    );
    const total = countResult.rows[0]?.total ?? 0;
    const dataValues = [...values, pageSize, (page - 1) * pageSize];
    const limitPosition = dataValues.length - 1;
    const offsetPosition = dataValues.length;
    const result = await pool.query(
      `SELECT
         RTRIM(rm.id_estabelecimento_cnes) AS id_estabelecimento_cnes,
         rm.id_data,
         dc.ano,
         dc.mes,
         RTRIM(e.id_municipio) AS id_municipio,
         l.nome_municipio,
         l.sigla_uf,
         e.id_tipo_unidade,
         tu.descricao AS tipo_unidade,
         rm.qtd_leito_cirurgico,
         rm.qtd_leito_clinico,
         rm.qtd_leito_complementar,
         rm.qtd_consultorio_clinica_basica_ambulatorial,
         rm.qtd_consultorio_clinica_especializada_ambulatorial,
         rm.qtd_consultorio_clinica_indiferenciada_ambulatorial,
         rm.qtd_consultorio_nao_medico_ambulatorial,
         rm.qtd_consultorio_odontologia_ambulatorial,
         ${managedColumn}
       ${joins}
       ${where}
       ORDER BY dc.ano DESC, dc.mes DESC, rm.id_estabelecimento_cnes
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
      response.status(500).json({ error: 'Não foi possível consultar os registros mensais.' });
    }
  }
});

router.use(createRegistrosMesCrudRouter(
  pool.query.bind(pool),
  isCrudEnabled,
  productionCrudEnabled || validationPreviewCrudEnabled ? remoteCrudAuthorization : undefined,
));

export default router;
