import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { PageHeading } from '../components/PageHeading';
import { ApiError, apiGet } from '../services/api';
import type {
  EstabelecimentosResponse,
  LocalizacaoOpcao,
  LocalizacoesResponse,
  TipoUnidadeOpcao,
  TiposUnidadeResponse,
} from '../types/estabelecimento';

interface Filters {
  cnes: string;
  municipio: string;
  uf: string;
  tipoUnidade: string;
}

interface ListingQuery {
  filters: Filters;
  page: number;
  pageSize: number;
}

const emptyFilters: Filters = { cnes: '', municipio: '', uf: '', tipoUnidade: '' };
const pageSizeOptions = [10, 20, 50, 100];
const numberFormatter = new Intl.NumberFormat('pt-BR');

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return `A API respondeu com erro HTTP ${error.status}. Verifique se o backend local está funcionando.`;
  }
  if (error instanceof TypeError) return 'Não foi possível acessar a API. Confira se o backend local está iniciado.';
  return 'Ocorreu um erro ao consultar estabelecimentos. Tente novamente.';
}

export function EstabelecimentosPage() {
  const [localizacoes, setLocalizacoes] = useState<LocalizacaoOpcao[]>([]);
  const [tiposUnidade, setTiposUnidade] = useState<TipoUnidadeOpcao[]>([]);
  const [draftFilters, setDraftFilters] = useState<Filters>(emptyFilters);
  const [query, setQuery] = useState<ListingQuery>({ filters: emptyFilters, page: 1, pageSize: 20 });
  const [result, setResult] = useState<EstabelecimentosResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadLookups() {
      try {
        const [locationsResponse, typesResponse] = await Promise.all([
          apiGet<LocalizacoesResponse>('localizacoes', controller.signal),
          apiGet<TiposUnidadeResponse>('tipos-unidade', controller.signal),
        ]);
        setLocalizacoes(locationsResponse.data);
        setTiposUnidade(typesResponse.data);
      } catch (loadError) {
        if (!controller.signal.aborted) setLookupError(getErrorMessage(loadError));
      } finally {
        if (!controller.signal.aborted) setLookupsLoading(false);
      }
    }
    void loadLookups();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize) });
    if (query.filters.cnes) params.set('cnes', query.filters.cnes);
    if (query.filters.municipio) params.set('municipio', query.filters.municipio);
    if (query.filters.uf) params.set('uf', query.filters.uf);
    if (query.filters.tipoUnidade) params.set('tipoUnidade', query.filters.tipoUnidade);

    async function loadEstabelecimentos() {
      setLoading(true);
      setError(null);
      try {
        const response = await apiGet<EstabelecimentosResponse>(`estabelecimentos?${params.toString()}`, controller.signal);
        setResult(response);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setResult(null);
          setError(getErrorMessage(loadError));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadEstabelecimentos();
    return () => controller.abort();
  }, [query]);

  const ufs = Array.from(new Set(
    localizacoes.map((location) => location.sigla_uf).filter((value): value is string => Boolean(value)),
  )).sort();
  const filteredMunicipios = draftFilters.uf
    ? localizacoes.filter((location) => location.sigla_uf === draftFilters.uf)
    : localizacoes;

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
    if (!pageSizeOptions.includes(pageSize) || pageSize > 100) return;
    setQuery((current) => ({ ...current, page: 1, pageSize }));
  }

  const pagination = result?.pagination;
  const total = pagination?.total ?? 0;
  const firstResult = total === 0 ? 0 : (query.page - 1) * query.pageSize + 1;
  const lastResult = Math.min(query.page * query.pageSize, total);
  const totalPages = pagination?.totalPages ?? 0;

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="CADASTRO CNES"
        title="Estabelecimentos"
        description="Consulte estabelecimentos por CNES, município, UF e tipo de unidade."
      />

      <section className="content-panel establishments-panel">
        <div className="establishments-panel__heading">
          <div className="panel-heading__title-group">
            <div className="panel-heading__icon"><Icon name="building" size={19} /></div>
            <div>
              <h2>Consulta de estabelecimentos</h2>
              <p>Os códigos CNES e municipais são mantidos como texto.</p>
            </div>
          </div>
        </div>

        <form className="establishment-filters" onSubmit={submitFilters}>
          <div className="establishment-filter-grid">
            <label className="filter-field" htmlFor="filter-cnes">
              <span>Código CNES</span>
              <div className="filter-input-wrap">
                <Icon name="building" size={16} />
                <input
                  id="filter-cnes"
                  name="cnes"
                  type="search"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={7}
                  placeholder="Pesquisar CNES"
                  value={draftFilters.cnes}
                  onChange={updateDraft}
                />
              </div>
            </label>

            <label className="filter-field" htmlFor="filter-municipio">
              <span>Município</span>
              <select
                id="filter-municipio"
                name="municipio"
                value={draftFilters.municipio}
                onChange={updateDraft}
                disabled={lookupsLoading || localizacoes.length === 0}
              >
                <option value="">Todos os municípios</option>
                {filteredMunicipios.map((location) => (
                  <option key={location.id_municipio} value={location.id_municipio}>
                    {location.nome_municipio ?? 'Município sem nome'}{location.sigla_uf ? ` · ${location.sigla_uf}` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="filter-field" htmlFor="filter-uf">
              <span>UF</span>
              <select
                id="filter-uf"
                name="uf"
                value={draftFilters.uf}
                onChange={(event) => {
                  const uf = event.currentTarget.value;
                  setDraftFilters((current) => ({
                    ...current,
                    uf,
                    municipio: '',
                  }));
                  setFilterError(null);
                }}
                disabled={lookupsLoading || ufs.length === 0}
              >
                <option value="">Todas as UFs</option>
                {ufs.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
              </select>
            </label>

            <label className="filter-field" htmlFor="filter-tipo">
              <span>Tipo de unidade</span>
              <select
                id="filter-tipo"
                name="tipoUnidade"
                value={draftFilters.tipoUnidade}
                onChange={updateDraft}
                disabled={lookupsLoading || tiposUnidade.length === 0}
              >
                <option value="">Todos os tipos</option>
                {tiposUnidade.map((type) => (
                  <option key={type.id_tipo_unidade} value={type.id_tipo_unidade}>{type.descricao}</option>
                ))}
              </select>
            </label>
          </div>

          {filterError || lookupError ? (
            <p className="filter-error" role="alert">{filterError ?? `Não foi possível carregar as opções de filtro. ${lookupError}`}</p>
          ) : null}

          <div className="filter-actions">
            <span className="filter-helper">A pesquisa por CNES aceita prefixos de até 7 dígitos.</span>
            <div>
              <button className="button button--quiet" type="button" onClick={clearFilters}>Limpar</button>
              <button className="button button--primary" type="submit"><Icon name="dashboard" size={15} /> Aplicar filtros</button>
            </div>
          </div>
        </form>

        <div className="establishments-results">
          {error ? (
            <div className="results-message results-message--error" role="alert">
              <Icon name="pulse" size={18} /><span>{error}</span>
            </div>
          ) : null}

          <div className="results-toolbar">
            <span className="results-count" aria-live="polite">
              {loading ? 'Carregando resultados…' : `Mostrando ${numberFormatter.format(firstResult)}–${numberFormatter.format(lastResult)} de ${numberFormatter.format(total)} resultados`}
            </span>
            <label className="page-size-control" htmlFor="page-size">
              <span>Por página</span>
              <select id="page-size" value={query.pageSize} onChange={changePageSize} disabled={loading}>
                {pageSizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
          </div>

          <div className="establishments-table-wrap" aria-busy={loading}>
            <table className="establishments-table">
              <thead>
                <tr>
                  <th scope="col">Código CNES</th>
                  <th scope="col">Município</th>
                  <th scope="col">UF</th>
                  <th scope="col">Tipo de unidade</th>
                  <th scope="col">Tipo de gestão</th>
                  <th scope="col">Vínculo ao SUS</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td className="table-state-cell" colSpan={6}><span className="loading-spinner" /> Consultando estabelecimentos…</td></tr>
                ) : null}
                {!loading && !error && result?.data.map((estabelecimento) => (
                  <tr key={estabelecimento.id_estabelecimento_cnes}>
                    <td><span className="cnes-value">{estabelecimento.id_estabelecimento_cnes}</span></td>
                    <td><span className="municipio-value">{estabelecimento.nome_municipio ?? '—'}</span><small className="municipio-code">{estabelecimento.id_municipio}</small></td>
                    <td><span className="uf-badge">{estabelecimento.sigla_uf ?? '—'}</span></td>
                    <td>{estabelecimento.tipo_unidade ?? '—'}</td>
                    <td>{estabelecimento.tipo_gestao ?? '—'}</td>
                    <td>{estabelecimento.indicador_vinculo_sus === null ? '—' : String(estabelecimento.indicador_vinculo_sus)}</td>
                  </tr>
                ))}
                {!loading && !error && result?.data.length === 0 ? (
                  <tr><td className="table-state-cell" colSpan={6}><div className="table-empty-state"><Icon name="building" size={22} /><strong>Nenhum estabelecimento encontrado</strong><span>Altere os filtros ou limpe a pesquisa para tentar novamente.</span></div></td></tr>
                ) : null}
                {!loading && error ? (
                  <tr><td className="table-state-cell" colSpan={6}><div className="table-empty-state"><strong>Os resultados não puderam ser carregados</strong><span>Confira a conexão com o backend e tente novamente.</span></div></td></tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="pagination-bar">
            <span className="pagination-page">Página {totalPages === 0 ? 0 : pagination?.page ?? query.page} de {totalPages}</span>
            <div className="pagination-actions">
              <button
                className="button button--pagination"
                type="button"
                onClick={() => setQuery((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
                disabled={loading || query.page <= 1}
              >Anterior</button>
              <button
                className="button button--pagination"
                type="button"
                onClick={() => setQuery((current) => ({ ...current, page: current.page + 1 }))}
                disabled={loading || totalPages === 0 || query.page >= totalPages}
              >Próxima</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
