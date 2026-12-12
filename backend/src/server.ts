import app from './app';
import {
  assertLocalCrudDatabaseIdentity,
  assertProductionCrudDatabaseIdentity,
  localCrudEnabled,
  pool,
  markProductionCrudDatabaseReady,
  productionCrudConfigurationWarning,
  productionCrudEnabled,
} from './config/database';

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT deve ser um número inteiro entre 1 e 65535.');
}

async function startServer(): Promise<void> {
  if (productionCrudConfigurationWarning) {
    console.warn(productionCrudConfigurationWarning);
  }

  if (localCrudEnabled) {
    try {
      await assertLocalCrudDatabaseIdentity();
    } catch {
      await pool.end();
      console.error('Backend não iniciou: a verificação da identidade local do banco falhou.');
      process.exitCode = 1;
      return;
    }
  }

  if (productionCrudEnabled) {
    try {
      await assertProductionCrudDatabaseIdentity();
      markProductionCrudDatabaseReady();
    } catch {
      // Mantém dashboard/GET no ar, mas a barreira dinâmica recusa toda mutação.
      console.warn('Preflight de escrita falhou; o backend seguirá somente leitura.');
    }
  }

  const server = app.listen(port, host, () => {
    console.log(`Backend CNES disponível em http://${host}:${port}`);
  });

  const shutdown = () => {
    server.close(() => {
      void pool.end().finally(() => process.exit(0));
    });
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

void startServer();
