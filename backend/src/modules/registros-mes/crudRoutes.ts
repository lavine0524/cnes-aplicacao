import { Router, type RequestHandler } from 'express';
import {
  validateCreateRegistroMes,
  validateDeleteRegistroMes,
  validateIdDataRouteParameter,
  validateUpdateRegistroMes,
  validateCnesRouteParameter,
} from '../shared/crudContracts';
import {
  protectCrudRouter,
  sendCrudError,
  sendCrudResult,
  type CrudQuery,
} from '../shared/crudExecution';

export function createRegistrosMesCrudRouter(
  query: CrudQuery,
  enabled: boolean | (() => boolean),
  authorization?: RequestHandler,
): Router {
  const router = Router();
  protectCrudRouter(router, enabled, authorization);

  router.post('/', async (request, response) => {
    try {
      const dados = validateCreateRegistroMes(request.body);
      const result = await query(
        'SELECT cnes_app.api_criar_registro_mes($1::jsonb) AS result',
        [JSON.stringify(dados)],
      );
      sendCrudResult(response, result, 201);
    } catch (error) {
      sendCrudError(response, error);
    }
  });

  router.put('/:cnes/:id_data', async (request, response) => {
    try {
      const cnes = validateCnesRouteParameter(request.params.cnes);
      const idData = validateIdDataRouteParameter(request.params.id_data);
      const { esperado, novos } = validateUpdateRegistroMes(request.body);
      const result = await query(
        'SELECT cnes_app.api_atualizar_registro_mes($1::text, $2::integer, $3::jsonb, $4::jsonb) AS result',
        [cnes, idData, JSON.stringify(esperado), JSON.stringify(novos)],
      );
      sendCrudResult(response, result, 200);
    } catch (error) {
      sendCrudError(response, error);
    }
  });

  router.delete('/:cnes/:id_data', async (request, response) => {
    try {
      const cnes = validateCnesRouteParameter(request.params.cnes);
      const idData = validateIdDataRouteParameter(request.params.id_data);
      const { esperado } = validateDeleteRegistroMes(request.body);
      const result = await query(
        'SELECT cnes_app.api_excluir_registro_mes($1::text, $2::integer, $3::jsonb) AS result',
        [cnes, idData, JSON.stringify(esperado)],
      );
      sendCrudResult(response, result, 200);
    } catch (error) {
      sendCrudError(response, error);
    }
  });

  return router;
}
