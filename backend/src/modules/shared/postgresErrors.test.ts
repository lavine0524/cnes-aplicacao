import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapSqlStateToHttp } from './postgresErrors';

test('mapeia SQLSTATE de CRUD para respostas HTTP sem mensagem interna', () => {
  assert.equal(mapSqlStateToHttp('22023').status, 400);
  assert.equal(mapSqlStateToHttp('P0002').status, 404);
  assert.equal(mapSqlStateToHttp('23503').status, 409);
  assert.equal(mapSqlStateToHttp('23505').status, 409);
  assert.equal(mapSqlStateToHttp('40001').status, 409);
  assert.equal(mapSqlStateToHttp('42501').status, 500);
  assert.equal(mapSqlStateToHttp('not-a-sqlstate').status, 500);
});
