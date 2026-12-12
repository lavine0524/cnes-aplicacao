import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isLocalValidationConnectionUrlValid,
  isProductionCrudConfigurationValid,
  resolveDatabaseEnvironmentMode,
  isRenderValidationPreviewConfigurationValid,
  type RenderValidationPreviewSettings,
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

const validPreviewSettings: RenderValidationPreviewSettings = {
  nodeEnv: 'production',
  host: '0.0.0.0',
  enabled: 'true',
  productionCrudEnabled: 'false',
  neonBranch: 'validacao-crud-v2',
  render: 'true',
  renderServiceName: 'cnes-aplicacao-api-preview',
  renderGitBranch: 'publicacao-auth0-crud',
  renderGitRepoSlug: 'lavine0524/cnes-aplicacao',
  endpointId: 'ep-validation-preview-123',
  databaseUrl: 'postgresql://cnes_backend:placeholder@ep-validation-preview-123.us-east-2.aws.neon.tech/bd-cnes-datasus?sslmode=require',
  authIssuer: 'https://tenant.example.auth0.com/',
  authAudience: 'https://api.example.test',
  allowedSubjects: ['auth0|approved-user'],
};

test('habilita Preview somente no serviço, repositório e branch de código autorizados', () => {
  assert.equal(isRenderValidationPreviewConfigurationValid(validPreviewSettings), true);
  assert.equal(isProductionCrudConfigurationValid({
    ...validSettings,
    neonBranch: validPreviewSettings.neonBranch,
  }), false, 'a branch de validação não deve habilitar o gate de produção');
});

test('recusa Preview fora do Render dedicado ou com gate de produção ligado', () => {
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, render: 'false' }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, renderServiceName: 'cnes-backend' }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, renderGitBranch: 'master' }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, renderGitRepoSlug: 'other/app' }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, productionCrudEnabled: 'true' }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, productionCrudEnabled: undefined }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, nodeEnv: 'development' }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, host: '127.0.0.1' }), false);
});

test('recusa Preview se branch, endpoint, banco, usuário ou SSL não corresponderem', () => {
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, neonBranch: 'dev-aplicacao' }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, endpointId: 'ep-other' }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({
    ...validPreviewSettings,
    databaseUrl: validPreviewSettings.databaseUrl?.replace('cnes_backend', 'owner'),
  }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({
    ...validPreviewSettings,
    databaseUrl: validPreviewSettings.databaseUrl?.replace('bd-cnes-datasus', 'other-db'),
  }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({
    ...validPreviewSettings,
    databaseUrl: validPreviewSettings.databaseUrl?.replace('?sslmode=require', ''),
  }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({
    ...validPreviewSettings,
    databaseUrl: validPreviewSettings.databaseUrl?.replace('sslmode=require', 'sslmode=disable'),
  }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({
    ...validPreviewSettings,
    databaseUrl: validPreviewSettings.databaseUrl?.replace('?sslmode=require', '?uselibpqcompat=true&sslmode=require'),
  }), false);
});

test('recusa Preview sem Auth0 completo e allowlist', () => {
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, authIssuer: undefined }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, authAudience: '' }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, allowedSubjects: [] }), false);
  assert.equal(isRenderValidationPreviewConfigurationValid({ ...validPreviewSettings, allowedSubjects: [' '] }), false);
});

test('seleciona Preview antes da regra de produção quando o serviço Preview está identificado', () => {
  assert.equal(resolveDatabaseEnvironmentMode({
    nodeEnv: 'production',
    neonBranch: 'validacao-crud-v2',
    localCrudEnabled: false,
    previewCrudRequested: true,
    previewConfigurationValid: isRenderValidationPreviewConfigurationValid(validPreviewSettings),
    renderServiceName: 'cnes-aplicacao-api-preview',
    renderGitBranch: 'publicacao-auth0-crud',
  }), 'render-preview');
});

test('não cai na mensagem de produção quando um Preview reconhecido está incompleto', () => {
  assert.throws(() => resolveDatabaseEnvironmentMode({
    nodeEnv: 'production',
    neonBranch: 'validacao-crud-v2',
    localCrudEnabled: false,
    previewCrudRequested: false,
    previewConfigurationValid: false,
    renderServiceName: 'cnes-aplicacao-api-preview',
    renderGitBranch: 'publicacao-auth0-crud',
  }), /Preview de validação recusado/);
});

test('mantém produção restrita a dev-aplicacao e recusa validacao-crud-v2 sem Preview completo', () => {
  assert.equal(resolveDatabaseEnvironmentMode({
    nodeEnv: 'production',
    neonBranch: 'dev-aplicacao',
    localCrudEnabled: false,
    previewCrudRequested: false,
    previewConfigurationValid: false,
  }), 'production');
  assert.throws(() => resolveDatabaseEnvironmentMode({
    nodeEnv: 'production',
    neonBranch: 'validacao-crud-v2',
    localCrudEnabled: false,
    previewCrudRequested: false,
    previewConfigurationValid: false,
  }), /produção só pode usar a branch dev-aplicacao/);
  assert.throws(() => resolveDatabaseEnvironmentMode({
    nodeEnv: 'production',
    neonBranch: 'dev-aplicacao',
    localCrudEnabled: false,
    previewCrudRequested: true,
    previewConfigurationValid: false,
  }), /Preview de validação recusado/);
});

test('preserva as restrições do modo local e a leitura sem CRUD', () => {
  assert.equal(resolveDatabaseEnvironmentMode({
    nodeEnv: 'development',
    neonBranch: 'validacao-crud-v2',
    host: '127.0.0.1',
    localCrudEnabled: true,
    previewCrudRequested: false,
    previewConfigurationValid: false,
  }), 'local');
  assert.throws(() => resolveDatabaseEnvironmentMode({
    nodeEnv: 'production',
    neonBranch: 'validacao-crud-v2',
    host: '0.0.0.0',
    localCrudEnabled: true,
    previewCrudRequested: false,
    previewConfigurationValid: false,
  }), /CRUD local recusado em produção/);
  assert.throws(() => resolveDatabaseEnvironmentMode({
    nodeEnv: 'development',
    neonBranch: 'validacao-crud-v2',
    host: '0.0.0.0',
    localCrudEnabled: true,
    previewCrudRequested: false,
    previewConfigurationValid: false,
  }), /HOST deve ser 127.0.0.1/);
  assert.equal(resolveDatabaseEnvironmentMode({
    nodeEnv: 'development',
    neonBranch: 'dev-aplicacao',
    localCrudEnabled: false,
    previewCrudRequested: false,
    previewConfigurationValid: false,
  }), 'read-only');
});

test('autoriza o novo serviço Preview', () => {
  const newSettings = {
    ...validPreviewSettings,
    renderServiceName: 'cnes-aplicacao-api-preview-qdmd',
  };

  assert.equal(
    isRenderValidationPreviewConfigurationValid(newSettings),
    true,
  );

  assert.equal(resolveDatabaseEnvironmentMode({
    nodeEnv: 'production',
    neonBranch: 'validacao-crud-v2',
    localCrudEnabled: false,
    previewCrudRequested: true,
    previewConfigurationValid:
      isRenderValidationPreviewConfigurationValid(newSettings),
    renderServiceName: newSettings.renderServiceName,
    renderGitBranch: 'publicacao-auth0-crud',
  }), 'render-preview');
});

test('recusa serviços Preview não autorizados', () => {
  for (const name of [
    'cnes-aplicacao-api-preview-outro',
    'cnes-aplicacao-api-preview-qdmd-extra',
  ]) {
    assert.equal(
      isRenderValidationPreviewConfigurationValid({
        ...validPreviewSettings,
        renderServiceName: name,
      }),
      false,
    );
  }
});

test('recusa o novo Preview com configuração incompleta', () => {
  assert.throws(() => resolveDatabaseEnvironmentMode({
    nodeEnv: 'production',
    neonBranch: 'dev-aplicacao',
    localCrudEnabled: false,
    previewCrudRequested: false,
    previewConfigurationValid: false,
    renderServiceName: 'cnes-aplicacao-api-preview-qdmd',
    renderGitBranch: 'master',
  }), /Preview de validação recusado/);
});
