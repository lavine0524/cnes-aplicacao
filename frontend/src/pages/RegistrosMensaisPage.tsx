import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { PageHeading } from '../components/PageHeading';
import { ApiError, apiGet } from '../services/api';
import type { Competencia, CompetenciasResponse } from '../types/dashboard';
import type { LocalizacaoOpcao, LocalizacoesResponse } from '../types/estabelecimento';
import type { RegistroMesLista, RegistrosMesResponse } from '../types/registro-mes';

interface Filters { id_data: string; cnes: string; municipio: string; uf: string }
interface ListingQuery { filters: Filters; page: number; pageSize: number }

const emptyFilters: Filters = { id_data: '', cnes: '', municipio: '', uf: '' };
const pageSizeOptions = [10, 20, 50, 100];
const numberFormatter = new Intl.NumberFormat('pt-BR');
const quantityColumns: Array<{ label: string; key: keyof RegistroMesLista }> = [
  { label: 'Clínica básica', key: 'qtd_consultorio_clinica_basica_ambulatorial' },
  { label: 'Clínica especializada', key: 'qtd_consultorio_clinica_especializada_ambulatorial' },
  { label: 'Clínica indiferenciada', key: 'qtd_consultorio_clinica_indiferenciada_ambulatorial' },
  { label: 'Não médicos', key: 'qtd_consultorio_nao_medico_ambulatorial' },
  { label: 'Odontologia', key: 'qtd_consultorio_odontologia_ambulatorial' },
];

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return `A API respondeu com erro HTTP ${error.status}. Confira se o backend local está funcionando.`;
  if (error instanceof TypeError) return 'Não foi possível acessar a API. Confira se o backend local está iniciado.';
  return 'Ocorreu um erro ao consultar os registros mensais. Tente novamente.';
}

function formatCompetence(ano: number, mes: number) {
  return `${String(mes).padStart(2, '0')}/${ano}`;
}

function displayQuantity(value: number | null) {
  return value === null ? '—' : numberFormatter.format(value);
}

export function RegistrosMensaisPage() {
  const [competencias, setCompetencias] = useState<Competencia[]>([]);
  const [localizacoes, setLocalizacoes] = useState<LocalizacaoOpcao[]>([]);
  const [draftFilters, setDraftFilters] = useState<Filters>(emptyFilters);
  const [query, setQuery] = useState<ListingQuery>({ filters: emptyFilters, page: 1, pageSize: 20 });
  const [result, setResult] = useState<RegistrosMesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadFilters() {
      try {
        const [competenciasResponse, locationsResponse] = await Promise.all([
          apiGet<CompetenciasResponse>('competencias', controller.signal),
          apiGet<LocalizacoesResponse>('localizacoes', controller.signal),
        ]);
        setCompetencias(competenciasResponse.data);
        setLocalizacoes(locationsResponse.data);
      } catch (loadError) {
        if (!controller.signal.aborted) setLookupError(errorMessage(loadError));
      } finally {
        if (!controller.signal.aborted) setLookupsLoading(false);
      }
    }
    void loadFilters();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize) });
    if (query.filters.id_data) params.set('id_data', query.filters.id_data);
    if (query.filters.cnes) params.set('cnes', query.filters.cnes);
    if (query.filters.municipio) params.set('municipio', query.filters.municipio);
    if (query.filters.uf) params.set('uf', query.filters.uf);

    async function loadRecords() {
      setLoading(true);
      setError(null);
      try {
        const response = await apiGet<RegistrosMesResponse>(`registros-mes?${params.toString()}`, controller.signal);
        setResult(response);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setResult(null);
          setError(errorMessage(loadError));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadRecords();
    return () => controller.abort();
  }, [query]);

  const ufs = Array.from(new Set(localizacoes.map((item) => item.sigla_uf).filter((uf): uf is string => Boolean(uf)))).sort();
  const filteredMunicipios = draftFilters.uf ? localizacoes.filter((item) => item.sigla_uf === draftFilters.uf) : localizacoes;

  function updateDraft(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value } = event.currentTarget;
    setDraftFilters((current) => ({ ...current, [name]: value }));
    setFilterError(null);
  }

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cnes = draftFilters.cnes.trim();
    if (cnes && !/^\d{1,7}$/.test(cnes)) {
      setFilterError('Informe até 7 dígitos para pesquisar o CNES.');
      return;
    }
    setFilterError(null);
    const filters = { ...draftFilters, cnes };
    setDraftFilters(filters);
    setQuery((current) => ({ ...current, filters, page: 1 }));
  }

  function clearFilters() {
    setDraftFilters(emptyFilters);
    setFilterError(null);
    setQuery((current) => ({ ...current, filters: emptyFilters, page: 1 }));
  }

  function changePageSize(event: ChangeEvent<HTMLSelectElement>) {
    const pageSize = Number(event.currentTarget.value);
    if (pageSizeOptions.includes(pageSize)) setQuery((current) => ({ ...current, page: 1, pageSize }));
  }

  const pagination = result?.pagination;
  const total = pagination?.total ?? 0;
  const firstResult = total === 0 ? 0 : (query.page - 1) * query.pageSize + 1;
  const lastResult = Math.min(query.page * query.pageSize, total);
  const totalPages = pagination?.totalPages ?? 0;

  return (
    <div className="page-stack">
      <PageHeading eyebrow="SÉRIE MENSAL CNES" title="Registros mensais" description="Consulte os quantitativos de leitos e consultórios por estabelecimento e competência." />
      <section className="content-panel establishments-panel monthly-records-panel">
        <div className="establishments-panel__heading">
          <div className="panel-heading__title-group">
            <div className="panel-heading__icon"><Icon name="pulse" size={19} /></div>
            <div><h2>Consulta de registros por competência</h2><p>Cada linha representa um CNES em um mês. As competências não são somadas entre si.</p></div>
          </div>
        </div>

        <form className="establishment-filters" onSubmit={submitFilters}>
          <div className="establishment-filter-grid monthly-record-filter-grid">
            <label className="filter-field" htmlFor="records-competence"><span>Competência</span>
              <select id="records-competence" name="id_data" value={draftFilters.id_data} onChange={updateDraft} disabled={lookupsLoading}>
                <option value="">Todas as competências</option>
                {competencias.map((item) => <option key={item.id_data} value={item.id_data}>{formatCompetence(item.ano, item.mes)}</option>)}
              </select>
            </label>
            <label className="filter-field" htmlFor="records-cnes"><span>Código CNES</span>
              <div className="filter-input-wrap"><Icon name="building" size={16} /><input id="records-cnes" name="cnes" type="search" inputMode="numeric" autoComplete="off" maxLength={7} placeholder="Pesquisar CNES" value={draftFilters.cnes} onChange={updateDraft} /></div>
            </label>
            <label className="filter-field" htmlFor="records-uf"><span>UF</span>
              <select id="records-uf" name="uf" value={draftFilters.uf} onChange={(event) => {
                const uf = event.currentTarget.value;
                setDraftFilters((current) => ({ ...current, uf, municipio: '' }));
                setFilterError(null);
              }} disabled={lookupsLoading || ufs.length === 0}>
                <option value="">Todas as UFs</option>{ufs.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
              </select>
            </label>
            <label className="filter-field" htmlFor="records-municipio"><span>Município</span>
              <select id="records-municipio" name="municipio" value={draftFilters.municipio} onChange={updateDraft} disabled={lookupsLoading || localizacoes.length === 0}>
                <option value="">Todos os municípios</option>
                {filteredMunicipios.map((item) => <option key={item.id_municipio} value={item.id_municipio}>{item.nome_municipio ?? 'Município sem nome'}{item.sigla_uf ? ` · ${item.sigla_uf}` : ''}</option>)}
              </select>
            </label>
          </div>
          {filterError || lookupError ? <p className="filter-error" role="alert">{filterError ?? `Não foi possível carregar as opções de filtro. ${lookupError}`}</p> : null}
          <div className="filter-actions"><span className="filter-helper">Os valores exibidos pertencem somente à competência de cada linha.</span><div>
            <button className="button button--quiet" type="button" onClick={clearFilters}>Limpar</button>
            <button className="button button--primary" type="submit"><Icon name="dashboard" size={15} /> Aplicar filtros</button>
          </div></div>
        </form>

        <div className="establishments-results">
          {error ? <div className="results-message results-message--error" role="alert"><Icon name="pulse" size={18} /><span>{error}</span></div> : null}
          <div className="results-toolbar">
            <span className="results-count" aria-live="polite">{loading ? 'Carregando resultados…' : `Mostrando ${numberFormatter.format(firstResult)}–${numberFormatter.format(lastResult)} de ${numberFormatter.format(total)} resultados`}</span>
            <label className="page-size-control" htmlFor="records-page-size"><span>Por página</span><select id="records-page-size" value={query.pageSize} onChange={changePageSize} disabled={loading}>{pageSizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
          </div>
          <div className="establishments-table-wrap monthly-records-table-wrap" aria-busy={loading}>
            <table className="establishments-table monthly-records-table">
              <thead>
                <tr><th rowSpan={2} scope="col">Competência</th><th rowSpan={2} scope="col">Código CNES</th><th rowSpan={2} scope="col">Município</th><th rowSpan={2} scope="col">UF</th><th rowSpan={2} scope="col">Tipo de unidade</th><th colSpan={3} scope="colgroup">Leitos</th><th colSpan={5} scope="colgroup">Consultórios</th></tr>
                <tr><th scope="col">Cirúrgicos</th><th scope="col">Clínicos</th><th scope="col">Complementares</th>{quantityColumns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}</tr>
              </thead>
              <tbody>
                {loading ? <tr><td className="table-state-cell" colSpan={13}><span className="loading-spinner" /> Consultando registros mensais…</td></tr> : null}
                {!loading && !error && result?.data.map((item) => <tr key={`${item.id_data}-${item.id_estabelecimento_cnes}`}>
                  <td><span className="competence-value">{formatCompetence(item.ano, item.mes)}</span></td>
                  <td><span className="cnes-value">{item.id_estabelecimento_cnes}</span></td>
                  <td><span className="municipio-value">{item.nome_municipio ?? '—'}</span><small className="municipio-code">{item.id_municipio}</small></td>
                  <td><span className="uf-badge">{item.sigla_uf ?? '—'}</span></td>
                  <td className="unit-type-cell">{item.tipo_unidade ?? '—'}</td>
                  <td className="quantity-cell">{displayQuantity(item.qtd_leito_cirurgico)}</td><td className="quantity-cell">{displayQuantity(item.qtd_leito_clinico)}</td><td className="quantity-cell">{displayQuantity(item.qtd_leito_complementar)}</td>
                  {quantityColumns.map((column) => <td className="quantity-cell" key={column.key}>{displayQuantity(item[column.key] as number | null)}</td>)}
                </tr>)}
                {!loading && !error && result?.data.length === 0 ? <tr><td className="table-state-cell" colSpan={13}><div className="table-empty-state"><Icon name="pulse" size={22} /><strong>Nenhum registro mensal encontrado</strong><span>Altere os filtros ou limpe a pesquisa para tentar novamente.</span></div></td></tr> : null}
                {!loading && error ? <tr><td className="table-state-cell" colSpan={13}><div className="table-empty-state"><strong>Os resultados não puderam ser carregados</strong><span>Confira a conexão com o backend e tente novamente.</span></div></td></tr> : null}
              </tbody>
            </table>
          </div>
          <div className="pagination-bar"><span className="pagination-page">Página {totalPages === 0 ? 0 : pagination?.page ?? query.page} de {totalPages}</span><div className="pagination-actions">
            <button className="button button--pagination" type="button" onClick={() => setQuery((current) => ({ ...current, page: Math.max(1, current.page - 1) }))} disabled={loading || query.page <= 1}>Anterior</button>
            <button className="button button--pagination" type="button" onClick={() => setQuery((current) => ({ ...current, page: current.page + 1 }))} disabled={loading || totalPages === 0 || query.page >= totalPages}>Próxima</button>
          </div></div>
        </div>
      </section>
    </div>
  );
}
