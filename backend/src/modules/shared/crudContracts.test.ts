import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CrudValidationError,
  validateCreateEstabelecimento,
  validateCreateRegistroMes,
  validateDeleteEstabelecimento,
  validateUpdateEstabelecimento,
} from './crudContracts';

test('valida criação de estabelecimento sem aceitar campos fora da allowlist', () => {
  const valid = {
    id_estabelecimento_cnes: '9999999',
    id_municipio: '2507507',
    cep: null,
    indicador_vinculo_sus: 1,
  };
  assert.deepEqual(validateCreateEstabelecimento(valid), valid);
  assert.throws(
    () => validateCreateEstabelecimento({ ...valid, cpf_cnpj: '00000000000000' }),
    CrudValidationError,
  );
  assert.throws(
    () => validateCreateEstabelecimento({ ...valid, id_estabelecimento_cnes: 9999999 }),
    CrudValidationError,
  );
});

test('valida quantidades mensais como inteiros PostgreSQL não negativos', () => {
  assert.deepEqual(
    validateCreateRegistroMes({ id_estabelecimento_cnes: '9999999', id_data: 249 }),
    { id_estabelecimento_cnes: '9999999', id_data: 249 },
  );
  assert.throws(
    () => validateCreateRegistroMes({
      id_estabelecimento_cnes: '9999999', id_data: 249, qtd_leito_clinico: -1,
    }),
    CrudValidationError,
  );
  assert.throws(
    () => validateCreateRegistroMes({
      id_estabelecimento_cnes: '9999999', id_data: 2_147_483_648,
    }),
    CrudValidationError,
  );
});

test('preserva integralmente o estado esperado de estabelecimento', () => {
  const esperado = {
    id_municipio: '2507507',
    tipo_pessoa: null,
    cep: '58000000',
    id_tipo_unidade: 5,
    tipo_turno: null,
    tipo_gestao: 'M',
    indicador_vinculo_sus: 1,
  };
  const parsed = validateUpdateEstabelecimento({ esperado, novos: esperado });
  assert.deepEqual(parsed.esperado, esperado);
  assert.deepEqual(validateDeleteEstabelecimento({ esperado }).esperado, esperado);
});
