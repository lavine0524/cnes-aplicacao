import { Router, type RequestHandler } from 'express';
import {
  validateCreateEstabelecimento,
  validateDeleteEstabelecimento,
  validateUpdateEstabelecimento,
  validateCnesRouteParameter,
} from '../shared/crudContracts';
import {
  protectCrudRouter,
  sendCrudError,
  sendCrudResult,
  type CrudQuery,
} from '../shared/crudExecution';

export function createEstabelecimentosCrudRouter(
  query: CrudQuery,
  enabled: boolean | (() => boolean),
  authorization?: RequestHandler,
): Router {
  const router = Router();
  protectCrudRouter(router, enabled, authorization);

  router.post('/', async (request, response) => {
    try {
      const dados = validateCreateEstabelecimento(request.body);
      const result = await query(
        'SELECT cnes_app.api_criar_estabelecimento($1::jsonb) AS result',
        [JSON.stringify(dados)],
      );
      sendCrudResult(response, result, 201);
    } catch (error) {
      sendCrudError(response, error);
    }
  });

  router.put('/:cnes', async (request, response) => {
    try {
      const cnes = validateCnesRouteParameter(request.params.cnes);
      const { esperado, novos } = validateUpdateEstabelecimento(request.body);
      const result = await query(
        'SELECT cnes_app.api_atualizar_estabelecimento($1::text, $2::jsonb, $3::jsonb) AS result',
        [cnes, JSON.stringify(esperado), JSON.stringify(novos)],
      );
      sendCrudResult(response, result, 200);
    } catch (error) {
      sendCrudError(response, error);
    }
  });

  router.delete('/:cnes', async (request, response) => {
    try {
      const cnes = validateCnesRouteParameter(request.params.cnes);
      const { esperado } = validateDeleteEstabelecimento(request.body);
      const result = await query(
        'SELECT cnes_app.api_excluir_estabelecimento($1::text, $2::jsonb) AS result',
        [cnes, JSON.stringify(esperado)],
      );
      sendCrudResult(response, result, 200);
    } catch (error) {
      sendCrudError(response, error);
    }
  });

  return router;
}
