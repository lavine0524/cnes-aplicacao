import { lazy, Suspense, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { Icon } from '../components/Icon';
import { PageHeading } from '../components/PageHeading';
import { ApiError, apiGet } from '../services/api';
import type { Competencia, CompetenciasResponse, DashboardComparisonResponse, DashboardResponse } from '../types/dashboard';

const colors = ['#278c70', '#4f8cb4', '#d49b42', '#8064a2', '#d36d58', '#55a7a0', '#7f8f49', '#b75e8a'];
const numberFormatter = new Intl.NumberFormat('pt-BR');
const ComparisonCharts = lazy(() => import('../components/ComparisonCharts').then((module) => ({ default: module.ComparisonCharts })));
const metricRows: Array<{ key: string; label: string; read: (item: DashboardResponse) => number }> = [
  { key: 'estabelecimentos', label: 'Estabelecimentos', read: (item) => item.indicadores.estabelecimentos },
  { key: 'leitos-cirurgicos', label: 'Leitos cirúrgicos', read: (item) => item.indicadores.leitos.cirurgicos },
  { key: 'leitos-clinicos', label: 'Leitos clínicos', read: (item) => item.indicadores.leitos.clinicos },
  { key: 'leitos-complementares', label: 'Leitos complementares', read: (item) => item.indicadores.leitos.complementares },
  { key: 'consultorios-basica', label: 'Consultórios de clínica básica', read: (item) => item.indicadores.consultorios.clinica_basica_ambulatorial },
  { key: 'consultorios-especializada', label: 'Consultórios de clínica especializada', read: (item) => item.indicadores.consultorios.clinica_especializada_ambulatorial },
  { key: 'consultorios-indiferenciada', label: 'Consultórios de clínica indiferenciada', read: (item) => item.indicadores.consultorios.clinica_indiferenciada_ambulatorial },
  { key: 'consultorios-nao-medicos', label: 'Consultórios não médicos', read: (item) => item.indicadores.consultorios.nao_medicos_ambulatorial },
  { key: 'consultorios-odontologia', label: 'Consultórios de odontologia', read: (item) => item.indicadores.consultorios.odontologia_ambulatorial },
];

function competenceLabel(item: Competencia) {
  return `${String(item.mes).padStart(2, '0')}/${item.ano}`;
}

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 400) return 'A API rejeitou a seleção. Escolha competências diferentes e confira os limites informados.';
    if (error.status === 404) return 'Uma ou mais competências selecionadas não foram encontradas na base.';
    return `A API respondeu com erro HTTP ${error.status}. Confira se o backend local está funcionando.`;
  }
  if (error instanceof TypeError) return 'Não foi possível acessar a API. Confira se o backend local está iniciado.';
  return 'Ocorreu um erro ao carregar a comparação. Tente novamente.';
}

function formatValue(value: number) {
  return numberFormatter.format(value);
}

function formatDifference(value: number) {
  if (value > 0) return `+${formatValue(value)}`;
  return formatValue(value);
}

export function ComparacaoPage() {
  const [competencias, setCompetencias] = useState<Competencia[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [candidateId, setCandidateId] = useState('');
  const [comparison, setComparison] = useState<DashboardResponse[]>([]);
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCompetencies() {
      try {
        const response = await apiGet<CompetenciasResponse>('competencias', controller.signal);
        setCompetencias(response.data);
        const initial = response.data.slice(0, 2).map((item) => item.id_data);
        setSelectedIds(initial);
        const firstAvailable = response.data.find((item) => !initial.includes(item.id_data));
        setCandidateId(firstAvailable ? String(firstAvailable.id_data) : '');
      } catch (loadError) {
        if (!controller.signal.aborted) setLookupError(errorMessage(loadError));
      } finally {
        if (!controller.signal.aborted) setLookupsLoading(false);
      }
    }
    void loadCompetencies();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (selectedIds.length < 2) {
      setComparison([]);
      return;
    }
    const controller = new AbortController();
    const params = new URLSearchParams({ competencias: selectedIds.join(',') });
    async function loadComparison() {
      setLoading(true);
      setError(null);
      try {
        const response = await apiGet<DashboardComparisonResponse>(`dashboard/comparacao?${params.toString()}`, controller.signal);
        setComparison(response.data);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setComparison([]);
          setError(errorMessage(loadError));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadComparison();
    return () => controller.abort();
  }, [selectedIds]);

  const selectedCompetencies = useMemo(
    () => selectedIds.map((id) => competencias.find((item) => item.id_data === id)).filter((item): item is Competencia => Boolean(item)),
    [competencias, selectedIds],
  );
  const availableCompetencies = competencias.filter((item) => !selectedIds.includes(item.id_data));
  const chartData = comparison.map((item) => ({
    label: competenceLabel(item.competencia),
    estabelecimentos: item.indicadores.estabelecimentos,
    leitosCirurgicos: item.indicadores.leitos.cirurgicos,
    leitosClinicos: item.indicadores.leitos.clinicos,
    leitosComplementares: item.indicadores.leitos.complementares,
    consultoriosBasica: item.indicadores.consultorios.clinica_basica_ambulatorial,
    consultoriosEspecializada: item.indicadores.consultorios.clinica_especializada_ambulatorial,
    consultoriosIndiferenciada: item.indicadores.consultorios.clinica_indiferenciada_ambulatorial,
    consultoriosNaoMedicos: item.indicadores.consultorios.nao_medicos_ambulatorial,
    consultoriosOdontologia: item.indicadores.consultorios.odontologia_ambulatorial,
  }));
  function addCompetency() {
    const id = Number(candidateId);
    if (!Number.isSafeInteger(id) || selectedIds.includes(id) || selectedIds.length >= competencias.length || selectedIds.length >= 249) return;
    setSelectedIds((current) => [...current, id]);
    const next = availableCompetencies.find((item) => item.id_data !== id);
    setCandidateId(next ? String(next.id_data) : '');
  }

  function removeCompetency(id: number) {
    if (selectedIds.length <= 2) return;
    setSelectedIds((current) => current.filter((item) => item !== id));
    setComparison((current) => current.filter((item) => item.competencia.id_data !== id));
    setCandidateId((current) => current || String(id));
  }

  function changeCandidate(event: ChangeEvent<HTMLSelectElement>) {
    setCandidateId(event.currentTarget.value);
  }

  return (
    <div className="page-stack">
      <PageHeading eyebrow="ANÁLISE TEMPORAL" title="Comparação de competências" description="Compare indicadores de cada período sem misturar seus valores." />
      <section className="content-panel comparison-panel comparison-data-panel">
        <div className="panel-heading">
          <div className="panel-heading__title-group">
            <div className="panel-heading__icon panel-heading__icon--blue"><Icon name="compare" size={19} /></div>
            <div><h2>Períodos lado a lado</h2><p>Selecione de 2 a 249 competências existentes para comparar.</p></div>
          </div>
          <span className="stage-badge">{selectedIds.length} selecionada{selectedIds.length === 1 ? '' : 's'}</span>
        </div>

        <div className="comparison-controls">
          <label className="filter-field" htmlFor="comparison-candidate"><span>Adicionar competência</span>
            <select id="comparison-candidate" value={candidateId} onChange={changeCandidate} disabled={lookupsLoading || availableCompetencies.length === 0}>
              {availableCompetencies.length === 0 ? <option value="">Todas as competências selecionadas</option> : null}
              {availableCompetencies.map((item) => <option key={item.id_data} value={item.id_data}>{competenceLabel(item)}</option>)}
            </select>
          </label>
          <button className="button button--primary" type="button" onClick={addCompetency} disabled={lookupsLoading || !candidateId || selectedIds.length >= 249}>
            <Icon name="compare" size={15} /> Adicionar
          </button>
          <span className="comparison-limit-note">O endpoint aceita até 249 competências por consulta.</span>
        </div>

        {lookupError ? <div className="results-message results-message--error" role="alert"><Icon name="pulse" size={18} /><span>{lookupError}</span></div> : null}
        {!lookupError && lookupsLoading ? <div className="comparison-state" aria-live="polite"><span className="loading-spinner" /><strong>Carregando competências…</strong><span>Buscando as opções disponíveis na API.</span></div> : null}
        {!lookupError && !lookupsLoading && competencias.length < 2 ? <div className="comparison-state comparison-state--empty"><Icon name="compare" size={22} /><strong>Não há competências suficientes</strong><span>A comparação requer pelo menos duas competências disponíveis.</span></div> : null}

        {selectedCompetencies.length > 0 ? <div className="comparison-selection" aria-label="Competências selecionadas">
          {selectedCompetencies.map((item, index) => <div className="comparison-selection-card" key={item.id_data}>
            <span className="comparison-selection-card__index" style={{ backgroundColor: colors[index % colors.length] }}>COMPETÊNCIA {index + 1}</span>
            <strong>{competenceLabel(item)}</strong>
            <button type="button" className="comparison-remove" onClick={() => removeCompetency(item.id_data)} disabled={selectedIds.length <= 2} aria-label={`Remover competência ${competenceLabel(item)}`} title={selectedIds.length <= 2 ? 'Mantenha pelo menos duas competências' : 'Remover competência'}>
              <Icon name="close" size={15} />
            </button>
          </div>)}
        </div> : null}

        <div className="comparison-note"><Icon name="pulse" size={18} /><span>Os valores de cada competência são apresentados separadamente. Diferenças numéricas comparam a seleção atual com a competência anterior na ordem da lista; elas não indicam, por si só, aumento ou redução de capacidade.</span></div>

        {error ? <div className="results-message results-message--error" role="alert"><Icon name="pulse" size={18} /><span>{error}</span></div> : null}
        {loading ? <div className="comparison-state" aria-live="polite"><span className="loading-spinner" /><strong>Carregando comparação…</strong><span>Consultando indicadores por competência.</span></div> : null}
        {!loading && !error && !lookupError && comparison.length === 0 && selectedIds.length >= 2 ? <div className="comparison-state comparison-state--empty"><Icon name="compare" size={22} /><strong>Nenhum dado para exibir</strong><span>A API não retornou indicadores para as competências selecionadas.</span></div> : null}

        {!loading && !error && comparison.length > 0 ? <div className="comparison-results">
          <Suspense fallback={<div className="comparison-state"><span className="loading-spinner" /><strong>Carregando gráficos…</strong></div>}><ComparisonCharts data={chartData} /></Suspense>

          <article className="content-panel comparison-table-panel">
            <div className="panel-heading"><div className="panel-heading__title-group"><div className="panel-heading__icon"><Icon name="dashboard" size={18} /></div><div><h2>Tabela comparativa</h2><p>Valores por competência e diferença numérica em relação à competência anterior selecionada.</p></div></div></div>
            <div className="comparison-table-scroll"><table className="comparison-data-table">
              <thead><tr><th scope="col">Indicador</th>{comparison.map((item, index) => <th key={item.competencia.id_data} scope="col"><span style={{ color: colors[index % colors.length] }}>{competenceLabel(item.competencia)}</span></th>)}{comparison.slice(1).map((item, index) => <th className="difference-heading" key={`diff-${item.competencia.id_data}`}>Dif. vs {competenceLabel(comparison[index].competencia)}</th>)}</tr></thead>
              <tbody>{metricRows.map((metric) => <tr key={metric.key}><th scope="row">{metric.label}</th>{comparison.map((item) => <td key={item.competencia.id_data}>{formatValue(metric.read(item))}</td>)}{comparison.slice(1).map((item, index) => <td className="comparison-difference" key={`diff-${metric.key}-${item.competencia.id_data}`}>{formatDifference(metric.read(item) - metric.read(comparison[index]))}</td>)}</tr>)}</tbody>
            </table></div>
          </article>
        </div> : null}
      </section>
    </div>
  );
}
