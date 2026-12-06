import { Router } from 'express';
import {
  assertAllowedQueryKeys,
  optionalPositiveInteger,
  optionalString,
  QueryValidationError,
  sendQueryError,
} from '../shared/queryParams';
import {
  CompetencyNotFoundError,
  getDashboardForCompetencies,
  getLatestCompetencyId,
} from './service';

const router = Router();
const MAX_COMPETENCIES = 249;
const MAX_DATABASE_ID = 2_147_483_647;

router.get('/', async (request, response) => {
  try {
    assertAllowedQueryKeys(request.query, ['id_data']);
    const requestedId = optionalPositiveInteger(request.query, 'id_data', MAX_DATABASE_ID);
    const idData = requestedId ?? await getLatestCompetencyId();

    if (idData === null) {
      response.status(404).json({ error: 'Nenhuma competência disponível.' });
      return;
    }

    const [dashboard] = await getDashboardForCompetencies([idData]);
    response.json(dashboard);
  } catch (error) {
    if (sendQueryError(response, error)) return;
    if (error instanceof CompetencyNotFoundError) {
      response.status(404).json({ error: error.message });
      return;
    }
    response.status(500).json({ error: 'Não foi possível calcular o dashboard.' });
  }
});

router.get('/comparacao', async (request, response) => {
  try {
    assertAllowedQueryKeys(request.query, ['competencias']);
    const rawIds = optionalString(
      request.query,
      'competencias',
      MAX_COMPETENCIES * 11,
      /^\d+(,\d+)+$/,
    );
    if (rawIds === undefined) {
      throw new QueryValidationError('Informe duas ou mais competências em competencias.');
    }

    const parts = rawIds.split(',');
    if (parts.length < 2 || parts.length > MAX_COMPETENCIES) {
      throw new QueryValidationError(`Informe entre 2 e ${MAX_COMPETENCIES} competências.`);
    }
    const ids = parts.map(Number);
    if (ids.some((id) => !Number.isSafeInteger(id) || id < 1 || id > MAX_DATABASE_ID)) {
      throw new QueryValidationError('Todas as competências devem ser ids positivos válidos.');
    }
    if (new Set(ids).size !== ids.length) {
      throw new QueryValidationError('Não repita competências na comparação.');
    }

    const data = await getDashboardForCompetencies(ids);
    response.json({ data });
  } catch (error) {
    if (sendQueryError(response, error)) return;
    if (error instanceof CompetencyNotFoundError) {
      response.status(404).json({ error: error.message });
      return;
    }
    response.status(500).json({ error: 'Não foi possível comparar as competências.' });
  }
});

export default router;
