import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEstabelecimentosCrudRouter } from './crudRoutes';
import { requestRouter } from '../shared/httpTestClient';
import type { CrudQuery } from '../shared/crudExecution';

const expectedState = {
  id_municipio: '2507507',
  tipo_pessoa: null,
  cep: null,
  id_tipo_unidade: null,
  tipo_turno: null,
  tipo_gestao: null,
  indicador_vinculo_sus: null,
};

function mockQuery(result: unknown = { id_estabelecimento_cnes: '9999999' }) {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const query: CrudQuery = async (sql, values) => {
    calls.push({ sql, values });
    return { rows: [{ result }] };
  };
  return { calls, query };
}

test('POST estabelecimento chama função parametrizada e retorna 201', async () => {
  const mock = mockQuery();
  const response = await requestRouter(createEstabelecimentosCrudRouter(mock.query, true), 'POST', '/', {
    id_estabelecimento_cnes: '9999999',
    id_municipio: '2507507',
  });
  assert.equal(response.status, 201);
  assert.match(mock.calls[0].sql, /^SELECT cnes_app\.api_criar_estabelecimento\(\$1::jsonb\)/);
  assert.deepEqual(JSON.parse(String(mock.calls[0].values[0])), {
    id_estabelecimento_cnes: '9999999', id_municipio: '2507507',
  });
});

test('PUT estabelecimento envia CNES e estado esperado completo como parâmetros', async () => {
  const mock = mockQuery();
  const response = await requestRouter(createEstabelecimentosCrudRouter(mock.query, true), 'PUT', '/9999999', {
    esperado: expectedState,
    novos: { ...expectedState, tipo_gestao: 'M' },
  });
  assert.equal(response.status, 200);
  assert.match(mock.calls[0].sql, /api_atualizar_estabelecimento\(\$1::text, \$2::jsonb, \$3::jsonb\)/);
  assert.equal(mock.calls[0].values[0], '9999999');
  assert.deepEqual(JSON.parse(String(mock.calls[0].values[1])), expectedState);
  assert.equal(JSON.parse(String(mock.calls[0].values[2])).tipo_gestao, 'M');
});

test('DELETE estabelecimento envia estado esperado e usa apenas função CRUD', async () => {
  const mock = mockQuery();
  const response = await requestRouter(createEstabelecimentosCrudRouter(mock.query, true), 'DELETE', '/9999999', {
    esperado: expectedState,
  });
  assert.equal(response.status, 200);
  assert.match(mock.calls[0].sql, /api_excluir_estabelecimento\(\$1::text, \$2::jsonb\)/);
  assert.deepEqual(JSON.parse(String(mock.calls[0].values[1]),), expectedState);
});

test('bloqueia escrita quando o CRUD não está autorizado e não chama o banco', async () => {
  const mock = mockQuery();
  const response = await requestRouter(createEstabelecimentosCrudRouter(mock.query, false), 'POST', '/', {
    id_estabelecimento_cnes: '9999999', id_municipio: '2507507',
  });
  assert.equal(response.status, 404);
  assert.equal(mock.calls.length, 0);
});

test('não expõe mensagem interna do PostgreSQL', async () => {
  const query: CrudQuery = async () => {
    throw { code: '42501', message: 'detalhe-interno-do-banco' };
  };
  const response = await requestRouter(createEstabelecimentosCrudRouter(query, true), 'POST', '/', {
    id_estabelecimento_cnes: '9999999', id_municipio: '2507507',
  });
  assert.equal(response.status, 500);
  assert.doesNotMatch(JSON.stringify(response.body), /detalhe-interno-do-banco/);
});

test('retorna conflito HTTP 409 quando o estado esperado ficou desatualizado', async () => {
  const query: CrudQuery = async () => {
    throw { code: '40001', message: 'detalhe-interno-do-conflito' };
  };
  const response = await requestRouter(
    createEstabelecimentosCrudRouter(query, true),
    'PUT',
    '/9999999',
    { esperado: expectedState, novos: { ...expectedState, tipo_gestao: 'M' } },
  );
  assert.equal(response.status, 409);
  assert.doesNotMatch(JSON.stringify(response.body), /detalhe-interno-do-conflito/);
});
