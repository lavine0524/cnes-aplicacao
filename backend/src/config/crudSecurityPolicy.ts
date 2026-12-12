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
    || settings.renderServiceName !== 'cnes-aplicacao-api-preview'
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
