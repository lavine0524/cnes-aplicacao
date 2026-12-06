import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { Pool } from 'pg';

// O fluxo de execução usa backend/ como diretório de trabalho.
dotenv.config({ path: resolve(process.cwd(), '.env') });

if (process.env.NEON_BRANCH !== 'dev-aplicacao') {
  throw new Error('Conexão recusada: NEON_BRANCH deve ser exatamente dev-aplicacao.');
}

const connectionString = process.env.DATABASE_URL;

if (!connectionString || connectionString.trim().length === 0) {
  throw new Error('Conexão recusada: DATABASE_URL não está configurada.');
}

export const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: true },
  max: 5,
});
