export interface ProductionCrudSettings {
  nodeEnv?: string;
  neonBranch?: string;
  enabled?: string;
  endpointId?: string;
  databaseUrl?: string;
  authIssuer?: string;
  authAudience?: string;
  allowedSubjects: readonly string[];
}

export interface RenderValidationPreviewSettings {
  nodeEnv?: string;
  host?: string;
  enabled?: string;
  productionCrudEnabled?: string;
  neonBranch?: string;
  render?: string;
  renderServiceName?: string;
  renderGitBranch?: string;
  renderGitRepoSlug?: string;
  endpointId?: string;
  databaseUrl?: string;
  authIssuer?: string;
  authAudience?: string;
  allowedSubjects: readonly string[];
}

export interface DatabaseEnvironmentSettings {
  nodeEnv?: string;
  neonBranch: string;
  host?: string;
  localCrudEnabled: boolean;
  previewCrudRequested: boolean;
  previewConfigurationValid: boolean;
  renderServiceName?: string;
  renderGitBranch?: string;
}

export type DatabaseEnvironmentMode = 'render-preview' | 'production' | 'local' | 'read-only';

function isAuthorizedRenderPreviewService(serviceName?: string): boolean {
  return serviceName === 'cnes-aplicacao-api-preview'
    || serviceName === 'cnes-aplicacao-api-preview-qdmd';
}

/** Identifies Preview candidates before applying the strict full Preview validation. */
export function isRenderValidationPreviewCandidate(
  settings: Pick<DatabaseEnvironmentSettings, 'previewCrudRequested' | 'renderServiceName' | 'renderGitBranch'>,
): boolean {
  return settings.previewCrudRequested
    || isAuthorizedRenderPreviewService(settings.renderServiceName)
    || settings.renderGitBranch === 'publicacao-auth0-crud';
}

/**
 * Resolves the startup branch before opening the pool. A candidate Preview must
 * pass the complete Preview policy; production otherwise remains dev-aplicacao-only.
 */
export function resolveDatabaseEnvironmentMode(
  settings: DatabaseEnvironmentSettings,
): DatabaseEnvironmentMode {
  const previewCandidate = isRenderValidationPreviewCandidate(settings);

  if (settings.nodeEnv === 'production') {
    if (settings.localCrudEnabled) {
      throw new Error('CRUD local recusado em produção.');
    }
    if (previewCandidate) {
      if (!settings.previewConfigurationValid) {
        throw new Error('Preview de validação recusado: serviço Render, branch, endpoint, banco, SSL ou Auth0 não corresponde à configuração autorizada.');
      }
      return 'render-preview';
    }
    if (settings.neonBranch !== 'dev-aplicacao') {
      throw new Error('Conexão recusada: produção só pode usar a branch dev-aplicacao.');
    }
    return 'production';
  }

  if (previewCandidate) {
    throw new Error('Preview de validação recusado: só pode ser usado em produção no serviço Render Preview autorizado.');
  }

  if (settings.localCrudEnabled) {
    if (settings.nodeEnv !== 'development') {
      throw new Error('CRUD local recusado: NODE_ENV deve ser development.');
    }
    if (settings.neonBranch !== 'validacao-crud-v2') {
      throw new Error('CRUD local recusado: NEON_BRANCH deve ser validacao-crud-v2.');
    }
    if ((settings.host ?? '127.0.0.1') !== '127.0.0.1') {
      throw new Error('CRUD local recusado: HOST deve ser 127.0.0.1.');
    }
    return 'local';
  }

  if (!['dev-aplicacao', 'validacao-crud'].includes(settings.neonBranch)) {
    throw new Error('Conexão recusada: branch não permitida para este ambiente.');
  }
  return 'read-only';
}

export function normalizeAuthIssuer(value: string | undefined): string | undefined {
  if (!value?.trim()) return undefined;
  try {
    const issuer = new URL(value.trim());
    if (
      issuer.protocol !== 'https:'
      || issuer.username
      || issuer.password
      || issuer.search
      || issuer.hash
      || (issuer.pathname !== '/' && issuer.pathname !== '')
    ) {
      return undefined;
    }
    return issuer.origin;
  } catch {
    return undefined;
  }
}

/** Validates the local write URL independently of the branch label. */
export function isLocalValidationConnectionUrlValid(
  databaseUrlValue: string | undefined,
  endpointIdValue: string | undefined,
): boolean {
  const endpointId = endpointIdValue?.trim();
  if (
    !databaseUrlValue?.trim()
    || !endpointId
    || !/^ep-[a-z0-9-]+$/i.test(endpointId)
  ) return false;

  try {
    const databaseUrl = new URL(databaseUrlValue);
    if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) return false;
    // pg-connection-string's libpq compatibility mode can disable certificate
    // verification for sslmode=require, overriding the Pool's ssl object.
    if (databaseUrl.searchParams.has('uselibpqcompat')) return false;
    const sslMode = databaseUrl.searchParams.get('sslmode')?.toLowerCase();
    if (sslMode && !['require', 'verify-ca', 'verify-full'].includes(sslMode)) return false;
    if (decodeURIComponent(databaseUrl.username) !== 'cnes_backend') return false;
    if (decodeURIComponent(databaseUrl.pathname.replace(/^\//, '')) !== 'bd-cnes-datasus') return false;

    const host = databaseUrl.hostname.toLowerCase();
    const expected = endpointId.toLowerCase();
    return (host.startsWith(`${expected}.`) || host.startsWith(`${expected}-pooler.`))
      && host.endsWith('.neon.tech');
  } catch {
    return false;
  }
}

/** Fail-closed gate for production CRUD configuration; it does not open a connection. */
export function isProductionCrudConfigurationValid(settings: ProductionCrudSettings): boolean {
  if (
    settings.enabled !== 'true'
    || settings.nodeEnv !== 'production'
    || settings.neonBranch !== 'dev-aplicacao'
    || !normalizeAuthIssuer(settings.authIssuer)
    || !settings.authAudience?.trim()
    || settings.allowedSubjects.length === 0
    || settings.allowedSubjects.some((subject) => !subject.trim())
  ) {
    return false;
  }

  const endpointId = settings.endpointId?.trim();
  if (!endpointId || !/^ep-[a-z0-9-]+$/i.test(endpointId) || !settings.databaseUrl?.trim()) return false;

  try {
    const databaseUrl = new URL(settings.databaseUrl);
    if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) return false;
    if (databaseUrl.searchParams.has('uselibpqcompat')) return false;
    const sslMode = databaseUrl.searchParams.get('sslmode')?.toLowerCase();
    if (sslMode && !['require', 'verify-ca', 'verify-full'].includes(sslMode)) return false;
    if (decodeURIComponent(databaseUrl.username) !== 'cnes_backend') return false;
    const databaseName = decodeURIComponent(databaseUrl.pathname.replace(/^\//, ''));
    if (databaseName !== 'bd-cnes-datasus') return false;

    const host = databaseUrl.hostname.toLowerCase();
    const expected = endpointId.toLowerCase();
    return (host.startsWith(`${expected}.`) || host.startsWith(`${expected}-pooler.`))
      && host.endsWith('.neon.tech');
  } catch {
    return false;
  }
}

/**
 * Enables the isolated validation Preview only on its dedicated Render service,
 * for the expected repository/code branch and a cnes_backend URL whose hostname
 * matches the separately configured validation endpoint ID.
 */
export function isRenderValidationPreviewConfigurationValid(
  settings: RenderValidationPreviewSettings,
): boolean {
  if (
    settings.enabled !== 'true'
    || settings.nodeEnv !== 'production'
    || settings.host !== '0.0.0.0'
    || settings.productionCrudEnabled !== 'false'
    || settings.neonBranch !== 'validacao-crud-v2'
    || settings.render !== 'true'
    || !isAuthorizedRenderPreviewService(settings.renderServiceName)
    || settings.renderGitBranch !== 'publicacao-auth0-crud'
    || settings.renderGitRepoSlug?.toLowerCase() !== 'lavine0524/cnes-aplicacao'
    || !normalizeAuthIssuer(settings.authIssuer)
    || !settings.authAudience?.trim()
    || settings.allowedSubjects.length === 0
    || settings.allowedSubjects.some((subject) => !subject.trim())
  ) {
    return false;
  }

  const endpointId = settings.endpointId?.trim();
  if (!endpointId || !/^ep-[a-z0-9-]+$/i.test(endpointId) || !settings.databaseUrl?.trim()) return false;

  try {
    const databaseUrl = new URL(settings.databaseUrl);
    if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) return false;
    if (databaseUrl.searchParams.has('uselibpqcompat')) return false;
    const sslMode = databaseUrl.searchParams.get('sslmode')?.toLowerCase();
    if (!sslMode || !['require', 'verify-ca', 'verify-full'].includes(sslMode)) return false;
    if (decodeURIComponent(databaseUrl.username) !== 'cnes_backend') return false;
    if (decodeURIComponent(databaseUrl.pathname.replace(/^\//, '')) !== 'bd-cnes-datasus') return false;

    const host = databaseUrl.hostname.toLowerCase();
    const expected = endpointId.toLowerCase();
    return (host.startsWith(`${expected}.`) || host.startsWith(`${expected}-pooler.`))
      && host.endsWith('.neon.tech');
  } catch {
    return false;
  }
}
