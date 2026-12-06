import { lazy, Suspense, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ApiError, apiGet } from '../services/api';
import type { Competencia, CompetenciasResponse, DashboardResponse } from '../types/dashboard';
import { Icon } from '../components/Icon';
import { MetricPreview } from '../components/MetricPreview';
import { PageHeading } from '../components/PageHeading';

const DashboardCharts = lazy(() => import('../components/DashboardCharts').then((module) => ({ default: module.DashboardCharts })));
const monthYearFormatter = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatCompetencia(competencia: Competencia): string {
  return monthYearFormatter.format(new Date(Date.UTC(competencia.ano, competencia.mes - 1, 1)));
}

function formatCompetenciaOption(competencia: Competencia): string {
  return `${String(competencia.mes).padStart(2, '0')}/${competencia.ano}`;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 404) return 'Não há indicadores disponíveis para essa competência.';
    return `A API respondeu com erro HTTP ${error.status}. Verifique se o backend local está funcionando.`;
  }
  if (error instanceof TypeError) return 'Não foi possível acessar a API. Confira se o backend local está iniciado.';
  return 'Ocorreu um erro ao carregar os indicadores. Tente novamente.';
}

export function DashboardPage() {
  const [competencias, setCompetencias] = useState<Competencia[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestController = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    requestController.current = controller;

    async function loadInitialData() {
      try {
        const competenceResponse = await apiGet<CompetenciasResponse>('competencias', controller.signal);
        setCompetencias(competenceResponse.data);

        if (competenceResponse.data.length === 0) {
          setDashboard(null);
          setSelectedId('');
          return;
        }

        const dashboardResponse = await apiGet<DashboardResponse>('dashboard', controller.signal);
        setDashboard(dashboardResponse);
        setSelectedId(String(dashboardResponse.competencia.id_data));
      } catch (loadError) {
        if (!controller.signal.aborted) setError(getErrorMessage(loadError));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadInitialData();
    return () => requestController.current?.abort();
  }, []);

  async function handleCompetenciaChange(event: ChangeEvent<HTMLSelectElement>) {
    const idData = event.target.value;
    setSelectedId(idData);
    setError(null);
    if (!idData) {
      setDashboard(null);
      return;
    }

    requestController.current?.abort();
    const controller = new AbortController();
    requestController.current = controller;
    setDashboard(null);
    setLoading(true);

    try {
      const response = await apiGet<DashboardResponse>(`dashboard?id_data=${encodeURIComponent(idData)}`, controller.signal);
      setDashboard(response);
    } catch (loadError) {
      if (!controller.signal.aborted) setError(getErrorMessage(loadError));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  const indicadores = dashboard?.indicadores;
  const hasData = (indicadores?.estabelecimentos ?? 0) > 0;

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="VISÃO GERAL"
        title="Dashboard"
        description="Indicadores da rede de estabelecimentos de saúde na competência selecionada."
        action={(
          <div className="competencia-control">
            <label htmlFor="dashboard-competencia">Competência</label>
            <div className="competencia-select-wrap">
              <Icon name="calendar" size={17} />
              <select
                id="dashboard-competencia"
                value={selectedId}
                onChange={handleCompetenciaChange}
                disabled={loading || competencias.length === 0}
              >
                {competencias.length === 0 ? <option value="">Sem competências</option> : null}
                {competencias.map((competencia) => (
                  <option key={competencia.id_data} value={competencia.id_data}>
                    {formatCompetenciaOption(competencia)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      />

      {loading ? (
        <section className="dashboard-state" role="status" aria-live="polite">
          <span className="loading-spinner" />
          <div><strong>Carregando indicadores</strong><span>Consultando a competência selecionada na API.</span></div>
        </section>
      ) : null}

      {!loading && error ? (
        <section className="dashboard-state dashboard-state--error" role="alert">
          <div className="dashboard-state__icon"><Icon name="pulse" size={20} /></div>
          <div><strong>Não foi possível carregar o Dashboard</strong><span>{error}</span></div>
        </section>
      ) : null}

      {!loading && !error && competencias.length === 0 ? (
        <section className="dashboard-state dashboard-state--empty" role="status">
          <div className="dashboard-state__icon"><Icon name="calendar" size={20} /></div>
          <div><strong>Nenhuma competência disponível</strong><span>A API não retornou períodos para exibir.</span></div>
        </section>
      ) : null}

      {!loading && !error && dashboard && indicadores ? (
        <div className="dashboard-data" aria-busy={loading}>
          <div className="dashboard-banner">
            <div className="dashboard-banner__symbol"><Icon name="pulse" size={22} /></div>
            <div>
              <strong>Competência selecionada: {formatCompetencia(dashboard.competencia)}</strong>
              <span>Os indicadores abaixo representam somente este período.</span>
            </div>
            <span className="stage-badge">ID {dashboard.competencia.id_data}</span>
          </div>

          {!hasData ? (
            <section className="dashboard-state dashboard-state--empty" role="status">
              <div className="dashboard-state__icon"><Icon name="building" size={20} /></div>
              <div><strong>Sem registros nesta competência</strong><span>Não há estabelecimentos mensais para o período selecionado.</span></div>
            </section>
          ) : null}

          <section className="metric-grid dashboard-main-metrics" aria-label="Estabelecimentos e leitos">
            <MetricPreview label="Estabelecimentos" value={indicadores.estabelecimentos} icon="building" accent="green" hint="Na competência selecionada" />
            <MetricPreview label="Leitos cirúrgicos" value={indicadores.leitos.cirurgicos} icon="pulse" accent="blue" hint="Total no período" />
            <MetricPreview label="Leitos clínicos" value={indicadores.leitos.clinicos} icon="pulse" accent="teal" hint="Total no período" />
            <MetricPreview label="Leitos complementares" value={indicadores.leitos.complementares} icon="pulse" accent="slate" hint="Total no período" />
          </section>

          <section className="dashboard-kpi-section" aria-labelledby="consultorios-title">
            <div className="section-title-row">
              <div><p className="eyebrow">CAPACIDADE AMBULATORIAL</p><h2 id="consultorios-title">Consultórios por categoria</h2></div>
              <span className="muted-label">{formatCompetenciaOption(dashboard.competencia)}</span>
            </div>
            <div className="consultorio-grid">
              <MetricPreview label="Clínica básica" value={indicadores.consultorios.clinica_basica_ambulatorial} icon="pulse" accent="green" hint="Ambulatorial" />
              <MetricPreview label="Clínica especializada" value={indicadores.consultorios.clinica_especializada_ambulatorial} icon="pulse" accent="blue" hint="Ambulatorial" />
              <MetricPreview label="Clínica indiferenciada" value={indicadores.consultorios.clinica_indiferenciada_ambulatorial} icon="pulse" accent="teal" hint="Ambulatorial" />
              <MetricPreview label="Não médicos" value={indicadores.consultorios.nao_medicos_ambulatorial} icon="pulse" accent="slate" hint="Ambulatorial" />
              <MetricPreview label="Odontologia" value={indicadores.consultorios.odontologia_ambulatorial} icon="pulse" accent="green" hint="Ambulatorial" />
            </div>
          </section>

          <Suspense fallback={(
            <section className="dashboard-state" role="status">
              <span className="loading-spinner" />
              <div><strong>Carregando gráficos</strong><span>Preparando as distribuições desta competência.</span></div>
            </section>
          )}>
            <DashboardCharts
              byUf={indicadores.estabelecimentos_por_uf}
              byType={indicadores.estabelecimentos_por_tipo_unidade}
            />
          </Suspense>
        </div>
      ) : null}
    </div>
  );
}
