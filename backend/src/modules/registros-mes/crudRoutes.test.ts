import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRegistrosMesCrudRouter } from './crudRoutes';
import { requestRouter } from '../shared/httpTestClient';
import type { CrudQuery } from '../shared/crudExecution';

const expectedState = {
  qtd_leito_cirurgico: 0,
  qtd_leito_clinico: 0,
  qtd_leito_complementar: 0,
  qtd_consultorio_clinica_basica_ambulatorial: 0,
  qtd_consultorio_clinica_especializada_ambulatorial: 0,
  qtd_consultorio_clinica_indiferenciada_ambulatorial: 0,
  qtd_consultorio_nao_medico_ambulatorial: 0,
  qtd_consultorio_odontologia_ambulatorial: 0,
};

function mockQuery() {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const query: CrudQuery = async (sql, values) => {
    calls.push({ sql, values });
    return { rows: [{ result: { id_estabelecimento_cnes: '9999999', id_data: 249 } }] };
  };
  return { calls, query };
}

test('POST registro mensal chama a função parametrizada com JSON validado', async () => {
  const mock = mockQuery();
  const response = await requestRouter(createRegistrosMesCrudRouter(mock.query, true), 'POST', '/', {
    id_estabelecimento_cnes: '9999999', id_data: 249, ...expectedState,
  });
  assert.equal(response.status, 201);
  assert.match(mock.calls[0].sql, /api_criar_registro_mes\(\$1::jsonb\)/);
  assert.deepEqual(JSON.parse(String(mock.calls[0].values[0])), {
    id_estabelecimento_cnes: '9999999', id_data: 249, ...expectedState,
  });
});

test('PUT registro mensal preserva a chave composta e ambos os estados completos', async () => {
  const mock = mockQuery();
  const response = await requestRouter(createRegistrosMesCrudRouter(mock.query, true), 'PUT', '/9999999/249', {
    esperado: expectedState,
    novos: { ...expectedState, qtd_leito_clinico: 3 },
  });
  assert.equal(response.status, 200);
  assert.match(mock.calls[0].sql, /api_atualizar_registro_mes\(\$1::text, \$2::integer, \$3::jsonb, \$4::jsonb\)/);
  assert.deepEqual(mock.calls[0].values.slice(0, 2), ['9999999', 249]);
  assert.deepEqual(JSON.parse(String(mock.calls[0].values[2])), expectedState);
  assert.equal(JSON.parse(String(mock.calls[0].values[3])).qtd_leito_clinico, 3);
});

test('DELETE registro mensal envia a chave composta e o esperado completo', async () => {
  const mock = mockQuery();
  const response = await requestRouter(createRegistrosMesCrudRouter(mock.query, true), 'DELETE', '/9999999/249', {
    esperado: expectedState,
  });
  assert.equal(response.status, 200);
  assert.match(mock.calls[0].sql, /api_excluir_registro_mes\(\$1::text, \$2::integer, \$3::jsonb\)/);
  assert.deepEqual(mock.calls[0].values.slice(0, 2), ['9999999', 249]);
  assert.deepEqual(JSON.parse(String(mock.calls[0].values[2])), expectedState);
});

test('rejeita id_data inválido antes de chamar o banco', async () => {
  const mock = mockQuery();
  const response = await requestRouter(createRegistrosMesCrudRouter(mock.query, true), 'PUT', '/9999999/2147483648', {
    esperado: expectedState, novos: expectedState,
  });
  assert.equal(response.status, 400);
  assert.equal(mock.calls.length, 0);
});
