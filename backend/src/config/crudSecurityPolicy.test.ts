import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isLocalValidationConnectionUrlValid,
  isProductionCrudConfigurationValid,
  type ProductionCrudSettings,
} from './crudSecurityPolicy';

const validSettings: ProductionCrudSettings = {
  nodeEnv: 'production',
  neonBranch: 'dev-aplicacao',
  enabled: 'true',
  endpointId: 'ep-verified-123',
  databaseUrl: 'postgresql://cnes_backend:placeholder@ep-verified-123.us-east-2.aws.neon.tech/bd-cnes-datasus?sslmode=require',
  authIssuer: 'https://tenant.example.auth0.com/',
  authAudience: 'https://api.example.test',
  allowedSubjects: ['auth0|approved-user'],
};

test('habilita o modo de produção somente quando todas as condições são válidas', () => {
  assert.equal(isProductionCrudConfigurationValid(validSettings), true);
});

test('mantém CRUD de produção desligado para ambiente, branch, role, endpoint ou banco divergentes', () => {
  assert.equal(isProductionCrudConfigurationValid({ ...validSettings, nodeEnv: 'development' }), false);
  assert.equal(isProductionCrudConfigurationValid({ ...validSettings, neonBranch: 'production' }), false);
  assert.equal(isProductionCrudConfigurationValid({ ...validSettings, databaseUrl: validSettings.databaseUrl?.replace('cnes_backend', 'admin') }), false);
  assert.equal(isProductionCrudConfigurationValid({ ...validSettings, endpointId: 'ep-other' }), false);
  assert.equal(isProductionCrudConfigurationValid({ ...validSettings, databaseUrl: validSettings.databaseUrl?.replace('bd-cnes-datasus', 'other-db') }), false);
});

test('mantém CRUD de produção desligado com autenticação ou allowlist incompletas', () => {
  assert.equal(isProductionCrudConfigurationValid({ ...validSettings, authIssuer: undefined }), false);
  assert.equal(isProductionCrudConfigurationValid({ ...validSettings, authIssuer: 'https://tenant.example.auth0.com/unexpected-path' }), false);
  assert.equal(isProductionCrudConfigurationValid({ ...validSettings, authAudience: '' }), false);
  assert.equal(isProductionCrudConfigurationValid({ ...validSettings, allowedSubjects: [] }), false);
  assert.equal(isProductionCrudConfigurationValid({ ...validSettings, enabled: 'false' }), false);
});

test('recusa modos sslmode que permitiriam conexão PostgreSQL sem validação TLS', () => {
  for (const sslMode of ['disable', 'allow', 'prefer']) {
    const url = new URL(validSettings.databaseUrl!);
    url.searchParams.set('sslmode', sslMode);
    assert.equal(
      isProductionCrudConfigurationValid({ ...validSettings, databaseUrl: url.toString() }),
      false,
      `sslmode=${sslMode} deve manter o CRUD de produção desativado`,
    );
  }
  assert.equal(
    isProductionCrudConfigurationValid({
      ...validSettings,
      databaseUrl: validSettings.databaseUrl?.replace('?sslmode=require', '?uselibpqcompat=true&sslmode=require'),
    }),
    false,
    'uselibpqcompat não pode enfraquecer a validação TLS',
  );
});

test('valida endpoint, role, database e TLS também no modo local', () => {
  const validUrl = 'postgresql://cnes_backend:placeholder@ep-validation-123.us-east-2.aws.neon.tech/bd-cnes-datasus?sslmode=require';
  assert.equal(isLocalValidationConnectionUrlValid(validUrl, 'ep-validation-123'), true);
  assert.equal(isLocalValidationConnectionUrlValid(validUrl.replace('/bd-cnes-datasus', '/other'), 'ep-validation-123'), false);
  assert.equal(isLocalValidationConnectionUrlValid(validUrl.replace('cnes_backend', 'admin'), 'ep-validation-123'), false);
  assert.equal(isLocalValidationConnectionUrlValid(validUrl, 'ep-other'), false);
  assert.equal(isLocalValidationConnectionUrlValid(validUrl.replace('sslmode=require', 'sslmode=disable'), 'ep-validation-123'), false);
  assert.equal(isLocalValidationConnectionUrlValid(
    validUrl.replace('sslmode=require', 'uselibpqcompat=true&sslmode=require'),
    'ep-validation-123',
  ), false);
});
