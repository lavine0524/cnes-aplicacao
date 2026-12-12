import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { Pool } from 'pg';
import {
  isLocalValidationConnectionUrlValid,
  isProductionCrudConfigurationValid,
  isRenderValidationPreviewConfigurationValid,
  normalizeAuthIssuer,
} from './crudSecurityPolicy';

// O fluxo local e o serviço Render iniciam com backend/ como diretório de trabalho.
dotenv.config({ path: resolve(process.cwd(), '.env') });

const nodeEnv = process.env.NODE_ENV;
const neonBranch = process.env.NEON_BRANCH ?? '';
export const localCrudEnabled = process.env.ENABLE_LOCAL_CNES_CRUD === 'true';
const productionCrudRequested = process.env.ENABLE_PRODUCTION_CNES_CRUD === 'true';
const validationPreviewCrudRequested = process.env.ENABLE_RENDER_PREVIEW_CNES_CRUD === 'true';
const connectionString = process.env.DATABASE_URL;

if (nodeEnv === 'production') {
  if (localCrudEnabled) {
    throw new Error('CRUD local recusado em produção.');
  }
  if (validationPreviewCrudRequested) {
    if (productionCrudRequested) {
      throw new Error('Preview de validação recusado: ENABLE_PRODUCTION_CNES_CRUD deve permanecer false.');
    }
    if (neonBranch !== 'validacao-crud-v2') {
      throw new Error('Preview de validação recusado: NEON_BRANCH deve ser validacao-crud-v2.');
    }
  } else if (neonBranch !== 'dev-aplicacao') {
    throw new Error('Conexão recusada: produção só pode usar a branch dev-aplicacao.');
  }
} else if (validationPreviewCrudRequested) {
  throw new Error('Preview de validação recusado: ENABLE_RENDER_PREVIEW_CNES_CRUD só pode ser usado em produção no Render Preview autorizado.');
} else if (localCrudEnabled) {
  if (nodeEnv !== 'development') {
    throw new Error('CRUD local recusado: NODE_ENV deve ser development.');
  }
  if (neonBranch !== 'validacao-crud-v2') {
    throw new Error('CRUD local recusado: NEON_BRANCH deve ser validacao-crud-v2.');
  }
  if ((process.env.HOST ?? '127.0.0.1') !== '127.0.0.1') {
    throw new Error('CRUD local recusado: HOST deve ser 127.0.0.1.');
  }
} else if (!['dev-aplicacao', 'validacao-crud'].includes(neonBranch)) {
  throw new Error('Conexão recusada: branch não permitida para este ambiente.');
}

if (!connectionString || connectionString.trim().length === 0) {
  throw new Error('Conexão recusada: DATABASE_URL não está configurada.');
}

const auth0Issuer = normalizeAuthIssuer(process.env.AUTH0_ISSUER_BASE_URL);
const auth0Audience = process.env.AUTH0_AUDIENCE?.trim();
const auth0AllowedSubjects = (process.env.AUTH0_ALLOWED_SUBJECTS ?? '')
  .split(',')
  .map((subject) => subject.trim())
  .filter(Boolean);
const productionEndpointId = process.env.NEON_APPLICATION_ENDPOINT_ID;
const previewEndpointId = process.env.NEON_PREVIEW_ENDPOINT_ID;

export const productionCrudEnabled = isProductionCrudConfigurationValid({
  nodeEnv,
  neonBranch,
  enabled: process.env.ENABLE_PRODUCTION_CNES_CRUD,
  endpointId: productionEndpointId,
  databaseUrl: connectionString,
  authIssuer: process.env.AUTH0_ISSUER_BASE_URL,
  authAudience: auth0Audience,
  allowedSubjects: auth0AllowedSubjects,
});

export const validationPreviewCrudEnabled = isRenderValidationPreviewConfigurationValid({
  nodeEnv,
  host: process.env.HOST,
  enabled: process.env.ENABLE_RENDER_PREVIEW_CNES_CRUD,
  productionCrudEnabled: process.env.ENABLE_PRODUCTION_CNES_CRUD,
  neonBranch,
  render: process.env.RENDER,
  renderServiceName: process.env.RENDER_SERVICE_NAME,
  renderGitBranch: process.env.RENDER_GIT_BRANCH,
  renderGitRepoSlug: process.env.RENDER_GIT_REPO_SLUG,
  endpointId: previewEndpointId,
  databaseUrl: connectionString,
  authIssuer: process.env.AUTH0_ISSUER_BASE_URL,
  authAudience: auth0Audience,
  allowedSubjects: auth0AllowedSubjects,
});

if (validationPreviewCrudRequested && !validationPreviewCrudEnabled) {
  throw new Error('Preview de validação recusado: serviço Render, branch de código, endpoint, banco, SSL ou Auth0 não corresponde à configuração autorizada.');
}

if (nodeEnv === 'production' && neonBranch === 'validacao-crud-v2' && !validationPreviewCrudEnabled) {
  throw new Error('Conexão recusada: validacao-crud-v2 só pode ser usada pelo serviço Preview explicitamente autorizado.');
}

let productionCrudDatabaseReady = false;
let validationPreviewCrudDatabaseReady = false;

/** Escreve somente após o preflight vivo do banco, sem suspender as rotas GET. */
export function isCrudEnabled(): boolean {
  return localCrudEnabled
    || (productionCrudEnabled && productionCrudDatabaseReady)
    || (validationPreviewCrudEnabled && validationPreviewCrudDatabaseReady);
}

export function markProductionCrudDatabaseReady(): void {
  if (productionCrudEnabled) productionCrudDatabaseReady = true;
}

export function markValidationPreviewCrudDatabaseReady(): void {
  if (validationPreviewCrudEnabled) validationPreviewCrudDatabaseReady = true;
}

export const productionCrudConfigurationWarning = productionCrudRequested && !productionCrudEnabled
  ? 'CRUD de produção solicitado, mas a configuração de autenticação, branch ou endpoint não foi validada. Escrita permanece desativada.'
  : undefined;

export const validationPreviewCrudConfigurationWarning = validationPreviewCrudRequested && !validationPreviewCrudEnabled
  ? 'CRUD do Preview de validação solicitado, mas sua configuração não foi validada. Escrita permanece desativada.'
  : undefined;

export const auth0ApiConfiguration = auth0Issuer && auth0Audience && auth0AllowedSubjects.length > 0
  ? {
      issuerBaseURL: auth0Issuer,
      audience: auth0Audience,
      allowedSubjects: auth0AllowedSubjects,
    }
  : undefined;

export const crudAuthConfiguration = productionCrudEnabled || validationPreviewCrudEnabled
  ? auth0ApiConfiguration
  : undefined;

function assertLocalValidationEndpoint(urlValue: string): void {
  if (!isLocalValidationConnectionUrlValid(urlValue, process.env.NEON_VALIDATION_ENDPOINT_ID)) {
    throw new Error('CRUD local recusado: NEON_VALIDATION_ENDPOINT_ID não está configurado corretamente.');
  }
}

if (localCrudEnabled) {
  assertLocalValidationEndpoint(connectionString);
}

export const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: true },
  max: 5,
});

/** Confirma a identidade efetiva do PostgreSQL antes de iniciar o modo CRUD local. */
export async function assertLocalCrudDatabaseIdentity(): Promise<void> {
  if (!localCrudEnabled) return;

  let currentUser: string | undefined;
  let currentDatabase: string | undefined;
  try {
    const result = await pool.query<{ currentUser: string; currentDatabase: string }>(
      'SELECT current_user AS "currentUser", current_database() AS "currentDatabase"',
    );
    currentUser = result.rows[0]?.currentUser;
    currentDatabase = result.rows[0]?.currentDatabase;
  } catch {
    throw new Error('CRUD local recusado: não foi possível validar a identidade da conexão PostgreSQL.');
  }

  if (currentUser !== 'cnes_backend') {
    throw new Error('CRUD local recusado: o usuário efetivo do PostgreSQL não é cnes_backend.');
  }
  if (currentDatabase !== 'bd-cnes-datasus') {
    throw new Error('CRUD local recusado: o banco efetivo do PostgreSQL não é bd-cnes-datasus.');
  }
}

/** Confirma a identidade e o privilégio mínimo antes de abrir CRUD de produção. */
async function assertSecureCrudDatabaseIdentity(enabled: boolean, mode: 'produção' | 'Preview'): Promise<void> {
  if (!enabled) return;

  const result = await pool.query<{
    currentUser: string;
    currentDatabase: string;
    functionsAllowed: boolean;
    publicReadsAllowed: boolean;
    publicWritesBlocked: boolean;
    markerReadsAllowed: boolean;
    markerWritesBlocked: boolean;
    snapshotsBlocked: boolean;
    executorPrivilegesValid: boolean;
    functionsProtected: boolean;
    onlyCrudFunctionsExecutable: boolean;
    publicFunctionExecuteBlocked: boolean;
    functionGrantsRestricted: boolean;
    runtimeMembershipValid: boolean;
    runtimeMembershipSecure: boolean;
    roleAttributesSafe: boolean;
    noUnexpectedRoleMemberships: boolean;
    schemaAccessAllowed: boolean;
  }>(`
    SELECT
      current_user AS "currentUser",
      current_database() AS "currentDatabase",
      (
        pg_catalog.has_function_privilege(current_user, 'cnes_app.api_criar_estabelecimento(jsonb)', 'EXECUTE')
        AND pg_catalog.has_function_privilege(current_user, 'cnes_app.api_atualizar_estabelecimento(text,jsonb,jsonb)', 'EXECUTE')
        AND pg_catalog.has_function_privilege(current_user, 'cnes_app.api_excluir_estabelecimento(text,jsonb)', 'EXECUTE')
        AND pg_catalog.has_function_privilege(current_user, 'cnes_app.api_criar_registro_mes(jsonb)', 'EXECUTE')
        AND pg_catalog.has_function_privilege(current_user, 'cnes_app.api_atualizar_registro_mes(text,integer,jsonb,jsonb)', 'EXECUTE')
        AND pg_catalog.has_function_privilege(current_user, 'cnes_app.api_excluir_registro_mes(text,integer,jsonb)', 'EXECUTE')
      ) AS "functionsAllowed",
      (
        SELECT pg_catalog.count(*) = 6 AND pg_catalog.bool_and(
          p.prosecdef
          AND pg_catalog.pg_get_userbyid(p.proowner) = 'cnes_crud_executor'
          AND COALESCE(p.proconfig, ARRAY[]::text[]) @> ARRAY['search_path=pg_catalog']::text[]
        )
        FROM pg_catalog.pg_proc p
        INNER JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'cnes_app'
          AND p.proname = ANY(ARRAY[
            'api_criar_estabelecimento',
            'api_atualizar_estabelecimento',
            'api_excluir_estabelecimento',
            'api_criar_registro_mes',
            'api_atualizar_registro_mes',
            'api_excluir_registro_mes'
          ]::text[])
      ) AS "functionsProtected",
      NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc p
        INNER JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'cnes_app'
          AND pg_catalog.has_function_privilege(current_user, p.oid, 'EXECUTE')
          AND p.proname <> ALL(ARRAY[
            'api_criar_estabelecimento',
            'api_atualizar_estabelecimento',
            'api_excluir_estabelecimento',
            'api_criar_registro_mes',
            'api_atualizar_registro_mes',
            'api_excluir_registro_mes'
          ]::text[])
      ) AS "onlyCrudFunctionsExecutable",
      NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc p
        INNER JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        CROSS JOIN LATERAL pg_catalog.aclexplode(
          COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
        ) AS acl
        WHERE n.nspname = 'cnes_app'
          AND acl.grantee = 0
          AND acl.privilege_type = 'EXECUTE'
      ) AS "publicFunctionExecuteBlocked",
      (
        SELECT pg_catalog.count(*) = 6 AND pg_catalog.bool_and(NOT EXISTS (
          SELECT 1
          FROM pg_catalog.aclexplode(
            COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
          ) AS acl
          WHERE acl.privilege_type = 'EXECUTE'
            AND acl.grantee <> p.proowner
            AND acl.grantee <> (SELECT r.oid FROM pg_catalog.pg_roles r WHERE r.rolname = 'cnes_runtime')
        ))
        FROM pg_catalog.pg_proc p
        INNER JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'cnes_app'
          AND p.proname = ANY(ARRAY[
            'api_criar_estabelecimento',
            'api_atualizar_estabelecimento',
            'api_excluir_estabelecimento',
            'api_criar_registro_mes',
            'api_atualizar_registro_mes',
            'api_excluir_registro_mes'
          ]::text[])
      ) AS "functionGrantsRestricted",
      (
        EXISTS (SELECT 1 FROM pg_catalog.pg_roles r WHERE r.rolname = 'cnes_runtime')
        AND pg_catalog.pg_has_role(current_user, 'cnes_runtime', 'USAGE')
      ) AS "runtimeMembershipValid",
      (
        EXISTS (
          SELECT 1
          FROM pg_catalog.pg_auth_members m
          JOIN pg_catalog.pg_roles member_role ON member_role.oid = m.member
          JOIN pg_catalog.pg_roles granted_role ON granted_role.oid = m.roleid
          WHERE member_role.rolname = current_user
            AND granted_role.rolname = 'cnes_runtime'
            AND m.inherit_option
            AND NOT m.set_option
            AND NOT m.admin_option
        )
        AND NOT pg_catalog.pg_has_role(current_user, 'cnes_runtime', 'SET')
      ) AS "runtimeMembershipSecure",
      (
        EXISTS (
          SELECT 1 FROM pg_catalog.pg_roles r
          WHERE r.rolname = current_user
            AND NOT r.rolsuper
            AND NOT r.rolcreaterole
            AND NOT r.rolcreatedb
            AND NOT r.rolreplication
            AND NOT r.rolbypassrls
        )
        AND EXISTS (
          SELECT 1 FROM pg_catalog.pg_roles r
          WHERE r.rolname = 'cnes_runtime'
            AND NOT r.rolcanlogin
            AND NOT r.rolsuper
            AND NOT r.rolcreaterole
            AND NOT r.rolcreatedb
            AND NOT r.rolreplication
            AND NOT r.rolbypassrls
        )
        AND EXISTS (
          SELECT 1 FROM pg_catalog.pg_roles r
          WHERE r.rolname = 'cnes_crud_executor'
            AND NOT r.rolcanlogin
            AND NOT r.rolsuper
            AND NOT r.rolcreaterole
            AND NOT r.rolcreatedb
            AND NOT r.rolreplication
            AND NOT r.rolbypassrls
        )
      ) AS "roleAttributesSafe",
      NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_roles r
        WHERE r.rolname NOT IN (current_user, 'cnes_runtime')
          AND pg_catalog.pg_has_role(current_user, r.oid, 'MEMBER')
      ) AS "noUnexpectedRoleMemberships",
      (
        pg_catalog.has_schema_privilege(current_user, 'public', 'USAGE')
        AND NOT pg_catalog.has_schema_privilege(current_user, 'public', 'CREATE')
        AND pg_catalog.has_schema_privilege(current_user, 'cnes_app', 'USAGE')
        AND NOT pg_catalog.has_schema_privilege(current_user, 'cnes_app', 'CREATE')
      ) AS "schemaAccessAllowed",
      (
        pg_catalog.has_table_privilege(current_user, 'public.estabelecimento', 'SELECT')
        AND pg_catalog.has_table_privilege(current_user, 'public.registro_mes', 'SELECT')
        AND pg_catalog.has_table_privilege(current_user, 'public.localizacao', 'SELECT')
        AND pg_catalog.has_table_privilege(current_user, 'public.tipo_unidade', 'SELECT')
        AND pg_catalog.has_table_privilege(current_user, 'public.data_competencia', 'SELECT')
      ) AS "publicReadsAllowed",
      NOT (
        pg_catalog.has_table_privilege(current_user, 'public.estabelecimento', 'INSERT')
        OR pg_catalog.has_table_privilege(current_user, 'public.estabelecimento', 'UPDATE')
        OR pg_catalog.has_table_privilege(current_user, 'public.estabelecimento', 'DELETE')
        OR pg_catalog.has_table_privilege(current_user, 'public.estabelecimento', 'TRUNCATE')
        OR pg_catalog.has_table_privilege(current_user, 'public.registro_mes', 'INSERT')
        OR pg_catalog.has_table_privilege(current_user, 'public.registro_mes', 'UPDATE')
        OR pg_catalog.has_table_privilege(current_user, 'public.registro_mes', 'DELETE')
        OR pg_catalog.has_table_privilege(current_user, 'public.registro_mes', 'TRUNCATE')
        OR pg_catalog.has_table_privilege(current_user, 'public.localizacao', 'INSERT')
        OR pg_catalog.has_table_privilege(current_user, 'public.localizacao', 'UPDATE')
        OR pg_catalog.has_table_privilege(current_user, 'public.localizacao', 'DELETE')
        OR pg_catalog.has_table_privilege(current_user, 'public.localizacao', 'TRUNCATE')
        OR pg_catalog.has_table_privilege(current_user, 'public.tipo_unidade', 'INSERT')
        OR pg_catalog.has_table_privilege(current_user, 'public.tipo_unidade', 'UPDATE')
        OR pg_catalog.has_table_privilege(current_user, 'public.tipo_unidade', 'DELETE')
        OR pg_catalog.has_table_privilege(current_user, 'public.tipo_unidade', 'TRUNCATE')
        OR pg_catalog.has_table_privilege(current_user, 'public.data_competencia', 'INSERT')
        OR pg_catalog.has_table_privilege(current_user, 'public.data_competencia', 'UPDATE')
        OR pg_catalog.has_table_privilege(current_user, 'public.data_competencia', 'DELETE')
        OR pg_catalog.has_table_privilege(current_user, 'public.data_competencia', 'TRUNCATE')
      ) AS "publicWritesBlocked",
      (
        pg_catalog.has_table_privilege(current_user, 'cnes_app.estabelecimentos_da_aplicacao', 'SELECT')
        AND pg_catalog.has_table_privilege(current_user, 'cnes_app.registros_da_aplicacao', 'SELECT')
      ) AS "markerReadsAllowed",
      NOT (
        pg_catalog.has_table_privilege(current_user, 'cnes_app.estabelecimentos_da_aplicacao', 'INSERT')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.estabelecimentos_da_aplicacao', 'UPDATE')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.estabelecimentos_da_aplicacao', 'DELETE')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.estabelecimentos_da_aplicacao', 'TRUNCATE')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.registros_da_aplicacao', 'INSERT')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.registros_da_aplicacao', 'UPDATE')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.registros_da_aplicacao', 'DELETE')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.registros_da_aplicacao', 'TRUNCATE')
      ) AS "markerWritesBlocked"
      ,NOT (
        pg_catalog.has_table_privilege(current_user, 'cnes_app.estabelecimentos_originais', 'SELECT')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.estabelecimentos_originais', 'INSERT')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.estabelecimentos_originais', 'UPDATE')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.estabelecimentos_originais', 'DELETE')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.estabelecimentos_originais', 'TRUNCATE')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.registros_originais', 'SELECT')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.registros_originais', 'INSERT')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.registros_originais', 'UPDATE')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.registros_originais', 'DELETE')
        OR pg_catalog.has_table_privilege(current_user, 'cnes_app.registros_originais', 'TRUNCATE')
      ) AS "snapshotsBlocked"
      ,(
        pg_catalog.has_schema_privilege('cnes_crud_executor', 'public', 'USAGE')
        AND pg_catalog.has_schema_privilege('cnes_crud_executor', 'cnes_app', 'USAGE')
        AND NOT pg_catalog.has_schema_privilege('cnes_crud_executor', 'public', 'CREATE')
        AND NOT pg_catalog.has_schema_privilege('cnes_crud_executor', 'cnes_app', 'CREATE')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'public.estabelecimento', 'SELECT')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'public.estabelecimento', 'INSERT')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'public.estabelecimento', 'UPDATE')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'public.estabelecimento', 'DELETE')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'public.registro_mes', 'SELECT')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'public.registro_mes', 'INSERT')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'public.registro_mes', 'UPDATE')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'public.registro_mes', 'DELETE')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'public.localizacao', 'SELECT')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'public.tipo_unidade', 'SELECT')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'public.data_competencia', 'SELECT')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.estabelecimentos_originais', 'SELECT')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.registros_originais', 'SELECT')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.estabelecimentos_da_aplicacao', 'SELECT')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.estabelecimentos_da_aplicacao', 'INSERT')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.registros_da_aplicacao', 'SELECT')
        AND pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.registros_da_aplicacao', 'INSERT')
        AND NOT (
          pg_catalog.has_table_privilege('cnes_crud_executor', 'public.localizacao', 'INSERT')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'public.localizacao', 'UPDATE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'public.localizacao', 'DELETE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'public.tipo_unidade', 'INSERT')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'public.tipo_unidade', 'UPDATE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'public.tipo_unidade', 'DELETE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'public.data_competencia', 'INSERT')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'public.data_competencia', 'UPDATE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'public.data_competencia', 'DELETE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.estabelecimentos_originais', 'INSERT')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.estabelecimentos_originais', 'UPDATE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.estabelecimentos_originais', 'DELETE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.registros_originais', 'INSERT')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.registros_originais', 'UPDATE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.registros_originais', 'DELETE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.estabelecimentos_da_aplicacao', 'UPDATE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.estabelecimentos_da_aplicacao', 'DELETE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.registros_da_aplicacao', 'UPDATE')
          OR pg_catalog.has_table_privilege('cnes_crud_executor', 'cnes_app.registros_da_aplicacao', 'DELETE')
        )
      ) AS "executorPrivilegesValid"
  `);

  const identity = result.rows[0];
  if (
    identity?.currentUser !== 'cnes_backend'
    || identity.currentDatabase !== 'bd-cnes-datasus'
    || identity.functionsAllowed !== true
    || identity.functionsProtected !== true
    || identity.onlyCrudFunctionsExecutable !== true
    || identity.publicFunctionExecuteBlocked !== true
    || identity.functionGrantsRestricted !== true
    || identity.runtimeMembershipValid !== true
    || identity.runtimeMembershipSecure !== true
    || identity.roleAttributesSafe !== true
    || identity.noUnexpectedRoleMemberships !== true
    || identity.schemaAccessAllowed !== true
    || identity.publicReadsAllowed !== true
    || identity.publicWritesBlocked !== true
    || identity.markerReadsAllowed !== true
    || identity.markerWritesBlocked !== true
    || identity.snapshotsBlocked !== true
    || identity.executorPrivilegesValid !== true
  ) {
    throw new Error(`CRUD de ${mode} recusado: a identidade ou os privilégios efetivos do PostgreSQL não correspondem à política autorizada.`);
  }
}

export function assertProductionCrudDatabaseIdentity(): Promise<void> {
  return assertSecureCrudDatabaseIdentity(productionCrudEnabled, 'produção');
}

export function assertValidationPreviewCrudDatabaseIdentity(): Promise<void> {
  return assertSecureCrudDatabaseIdentity(validationPreviewCrudEnabled, 'Preview');
}
