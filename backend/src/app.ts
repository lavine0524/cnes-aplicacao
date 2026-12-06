import express from 'express';
import competenciasRouter from './modules/competencias/routes';
import dashboardRouter from './modules/dashboard/routes';
import databaseHealthRouter from './modules/database/healthRoute';
import estabelecimentosRouter from './modules/estabelecimentos/routes';
import localizacoesRouter from './modules/localizacoes/routes';
import registrosMesRouter from './modules/registros-mes/routes';
import tiposUnidadeRouter from './modules/tipos-unidade/routes';

const app = express();

const configuredOrigins = process.env.CORS_ALLOWED_ORIGINS
  ?? 'http://127.0.0.1:5173,http://localhost:5173';
const allowedOrigins = new Set(
  configuredOrigins.split(',').map((origin) => origin.trim()).filter(Boolean),
);

if (allowedOrigins.has('*')) {
  throw new Error('CORS_ALLOWED_ORIGINS deve conter origens explícitas, sem wildcard.');
}

app.use((request, response, next) => {
  const origin = request.get('Origin');
  if (request.method === 'OPTIONS') {
    const requestedMethod = request.get('Access-Control-Request-Method');
    if (!origin || !allowedOrigins.has(origin) || (requestedMethod && requestedMethod !== 'GET')) {
      response.sendStatus(403);
      return;
    }
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Accept');
    response.vary('Origin');
    response.sendStatus(204);
    return;
  }
  if (origin && allowedOrigins.has(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.vary('Origin');
  }
  next();
});

app.use(express.json());

app.get('/api/health', (_request, response) => {
  response.status(200).json({ status: 'ok' });
});

app.use('/api/competencias', competenciasRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api', databaseHealthRouter);
app.use('/api/estabelecimentos', estabelecimentosRouter);
app.use('/api/localizacoes', localizacoesRouter);
app.use('/api/registros-mes', registrosMesRouter);
app.use('/api/tipos-unidade', tiposUnidadeRouter);

export default app;
