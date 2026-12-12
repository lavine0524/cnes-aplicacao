import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { PageHeading } from '../components/PageHeading';
import { CrudDialog } from '../components/CrudDialog';
import { useApplicationAuth } from '../auth/AuthProvider';
import { ApiError, apiDelete, apiGet, apiPost, apiPut } from '../services/api';
import type {
  EstabelecimentoFormulario,
  EstabelecimentosResponse,
  EstabelecimentoLista,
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

type EstablishmentForm = {
  id_estabelecimento_cnes: string;
  id_municipio: string;
  tipo_pessoa: string;
  cep: string;
  id_tipo_unidade: string;
  tipo_turno: string;
  tipo_gestao: string;
  indicador_vinculo_sus: string;
};

type EstablishmentDialogState = { mode: 'create' } | { mode: 'edit'; item: EstabelecimentoLista };

const emptyEstablishmentForm: EstablishmentForm = {
  id_estabelecimento_cnes: '', id_municipio: '', tipo_pessoa: '', cep: '',
  id_tipo_unidade: '', tipo_turno: '', tipo_gestao: '', indicador_vinculo_sus: '',
};

function establishmentExpectedState(item: EstabelecimentoLista): Omit<EstabelecimentoFormulario, 'id_estabelecimento_cnes'> {
  return {
    id_municipio: item.id_municipio,
    tipo_pessoa: item.tipo_pessoa,
    cep: item.cep,
    id_tipo_unidade: item.id_tipo_unidade,
    tipo_turno: item.tipo_turno,
    tipo_gestao: item.tipo_gestao,
    indicador_vinculo_sus: item.indicador_vinculo_sus,
  };
}

function nullableText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function nullableInteger(value: string): number | null {
  return value === '' ? null : Number(value);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return `A API respondeu com erro HTTP ${error.status}. Verifique se o backend local está funcionando.`;
  }
  if (error instanceof TypeError) return 'Não foi possível acessar a API. Confira se o backend local está iniciado.';
  return 'Ocorreu um erro ao consultar estabelecimentos. Tente novamente.';
}

function mutationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof TypeError) return 'Não foi possível acessar a API. Confira se o backend local está iniciado.';
  return 'Não foi possível concluir a operação. Tente novamente.';
}

export function EstabelecimentosPage() {
  const auth = useApplicationAuth();
  const crudUiEnabled = import.meta.env.DEV || (auth.configured && auth.authenticated && auth.authorized);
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
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [dialog, setDialog] = useState<EstablishmentDialogState | null>(null);
  const [form, setForm] = useState<EstablishmentForm>(emptyEstablishmentForm);
  const [mutationBusy, setMutationBusy] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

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
  }, [query, refreshVersion]);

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

  function openCreateDialog() {
    setForm(emptyEstablishmentForm);
    setMutationError(null);
    setSuccessMessage(null);
    setDialog({ mode: 'create' });
  }

  function openEditDialog(item: EstabelecimentoLista) {
    setForm({
      id_estabelecimento_cnes: item.id_estabelecimento_cnes,
      id_municipio: item.id_municipio,
      tipo_pessoa: item.tipo_pessoa ?? '',
      cep: item.cep ?? '',
      id_tipo_unidade: item.id_tipo_unidade === null ? '' : String(item.id_tipo_unidade),
      tipo_turno: item.tipo_turno ?? '',
      tipo_gestao: item.tipo_gestao ?? '',
      indicador_vinculo_sus: item.indicador_vinculo_sus === null ? '' : String(item.indicador_vinculo_sus),
    });
    setMutationError(null);
    setSuccessMessage(null);
    setDialog({ mode: 'edit', item });
  }

  function updateForm(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value } = event.currentTarget;
    setForm((current) => ({ ...current, [name]: value }));
    setMutationError(null);
  }

  async function submitEstablishment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog) return;
    const cnes = form.id_estabelecimento_cnes.trim();
    if (dialog.mode === 'create' && !/^\d{7}$/.test(cnes)) {
      setMutationError('O CNES deve conter exatamente 7 dígitos.');
      return;
    }
    if (!/^\d+$/.test(form.id_municipio)) {
      setMutationError('Selecione um município válido.');
      return;
    }
    const novos: Omit<EstabelecimentoFormulario, 'id_estabelecimento_cnes'> = {
      id_municipio: form.id_municipio,
      tipo_pessoa: nullableText(form.tipo_pessoa),
      cep: nullableText(form.cep),
      id_tipo_unidade: nullableInteger(form.id_tipo_unidade),
      tipo_turno: nullableText(form.tipo_turno),
      tipo_gestao: nullableText(form.tipo_gestao),
      indicador_vinculo_sus: nullableInteger(form.indicador_vinculo_sus),
    };

    setMutationBusy(true);
    setMutationError(null);
    try {
      if (dialog.mode === 'create') {
        const dados: EstabelecimentoFormulario = { id_estabelecimento_cnes: cnes, ...novos };
        await apiPost('estabelecimentos', dados, import.meta.env.DEV ? undefined : await auth.getAccessToken());
        setSuccessMessage(`Estabelecimento CNES ${cnes} cadastrado com sucesso.`);
      } else {
        await apiPut(`estabelecimentos/${encodeURIComponent(dialog.item.id_estabelecimento_cnes)}`, {
          esperado: establishmentExpectedState(dialog.item),
          novos,
        }, import.meta.env.DEV ? undefined : await auth.getAccessToken());
        setSuccessMessage(`Estabelecimento CNES ${dialog.item.id_estabelecimento_cnes} atualizado com sucesso.`);
      }
      setDialog(null);
      setRefreshVersion((version) => version + 1);
    } catch (error) {
      setMutationError(mutationErrorMessage(error));
    } finally {
      setMutationBusy(false);
    }
  }

  async function deleteEstablishment(item: EstabelecimentoLista) {
    if (item.gerenciado_pela_aplicacao !== true) return;
    const confirmed = window.confirm(
      `Excluir o estabelecimento CNES ${item.id_estabelecimento_cnes}? Esta ação não pode ser desfeita.`,
    );
    if (!confirmed) return;

    setMutationBusy(true);
    setMutationError(null);
    setSuccessMessage(null);
    try {
      await apiDelete(`estabelecimentos/${encodeURIComponent(item.id_estabelecimento_cnes)}`, {
        esperado: establishmentExpectedState(item),
      }, import.meta.env.DEV ? undefined : await auth.getAccessToken());
      setSuccessMessage(`Estabelecimento CNES ${item.id_estabelecimento_cnes} excluído com sucesso.`);
      setRefreshVersion((version) => version + 1);
    } catch (error) {
      setMutationError(mutationErrorMessage(error));
    } finally {
      setMutationBusy(false);
    }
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
        <div className="establishments-panel__heading crud-panel-heading">
          <div className="panel-heading__title-group">
            <div className="panel-heading__icon"><Icon name="building" size={19} /></div>
            <div>
              <h2>Consulta de estabelecimentos</h2>
              <p>Os códigos CNES e municipais são mantidos como texto.</p>
            </div>
          </div>
          {crudUiEnabled ? <button className="button button--primary" type="button" onClick={openCreateDialog}>Adicionar estabelecimento</button> : null}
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
          {successMessage ? <p className="crud-feedback crud-feedback--success" role="status">{successMessage}</p> : null}
          {mutationError && !dialog ? <p className="crud-feedback crud-feedback--error" role="alert">{mutationError}</p> : null}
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
                  {crudUiEnabled ? <th scope="col">Ações</th> : null}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td className="table-state-cell" colSpan={crudUiEnabled ? 7 : 6}><span className="loading-spinner" /> Consultando estabelecimentos…</td></tr>
                ) : null}
                {!loading && !error && result?.data.map((estabelecimento) => (
                  <tr key={estabelecimento.id_estabelecimento_cnes}>
                    <td><span className="cnes-value">{estabelecimento.id_estabelecimento_cnes}</span></td>
                    <td><span className="municipio-value">{estabelecimento.nome_municipio ?? '—'}</span><small className="municipio-code">{estabelecimento.id_municipio}</small></td>
                    <td><span className="uf-badge">{estabelecimento.sigla_uf ?? '—'}</span></td>
                    <td>{estabelecimento.tipo_unidade ?? '—'}</td>
                    <td>{estabelecimento.tipo_gestao ?? '—'}</td>
                    <td>{estabelecimento.indicador_vinculo_sus === null ? '—' : String(estabelecimento.indicador_vinculo_sus)}</td>
                    {crudUiEnabled ? <td className="crud-actions-cell">
                      {estabelecimento.gerenciado_pela_aplicacao === true ? <div className="crud-row-actions">
                        <button className="button button--quiet" type="button" onClick={() => openEditDialog(estabelecimento)} disabled={mutationBusy}>Editar</button>
                        <button className="button button--danger-quiet" type="button" onClick={() => void deleteEstablishment(estabelecimento)} disabled={mutationBusy}>Excluir</button>
                      </div> : <span className="managed-readonly">{estabelecimento.gerenciado_pela_aplicacao === false ? 'Original' : 'Não verificado'}</span>}
                    </td> : null}
                  </tr>
                ))}
                {!loading && !error && result?.data.length === 0 ? (
                  <tr><td className="table-state-cell" colSpan={crudUiEnabled ? 7 : 6}><div className="table-empty-state"><Icon name="building" size={22} /><strong>Nenhum estabelecimento encontrado</strong><span>Altere os filtros ou limpe a pesquisa para tentar novamente.</span></div></td></tr>
                ) : null}
                {!loading && error ? (
                  <tr><td className="table-state-cell" colSpan={crudUiEnabled ? 7 : 6}><div className="table-empty-state"><strong>Os resultados não puderam ser carregados</strong><span>Confira a conexão com o backend e tente novamente.</span></div></td></tr>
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
      {dialog ? <CrudDialog
        title={dialog.mode === 'create' ? 'Adicionar estabelecimento' : `Editar CNES ${dialog.item.id_estabelecimento_cnes}`}
        description="Os dados são enviados ao backend local e validados antes de salvar."
        submitLabel={dialog.mode === 'create' ? 'Cadastrar' : 'Salvar alterações'}
        busy={mutationBusy}
        error={mutationError}
        onClose={() => { if (!mutationBusy) { setDialog(null); setMutationError(null); } }}
        onSubmit={submitEstablishment}
      >
        {dialog.mode === 'create' ? <label className="crud-field" htmlFor="crud-cnes">
          <span>Código CNES <b>*</b></span>
          <input id="crud-cnes" name="id_estabelecimento_cnes" value={form.id_estabelecimento_cnes} onChange={updateForm} inputMode="numeric" maxLength={7} pattern="[0-9]{7}" required />
          <small>Informe exatamente 7 dígitos.</small>
        </label> : <div className="crud-readonly-key"><span>Código CNES</span><strong>{dialog.item.id_estabelecimento_cnes}</strong></div>}
        <label className="crud-field" htmlFor="crud-municipio">
          <span>Município <b>*</b></span>
          <select id="crud-municipio" name="id_municipio" value={form.id_municipio} onChange={updateForm} required>
            <option value="">Selecione um município</option>
            {localizacoes.map((location) => <option key={location.id_municipio} value={location.id_municipio}>{location.nome_municipio ?? 'Município sem nome'}{location.sigla_uf ? ` · ${location.sigla_uf}` : ''} ({location.id_municipio})</option>)}
          </select>
        </label>
        <label className="crud-field" htmlFor="crud-tipo-unidade"><span>Tipo de unidade</span>
          <select id="crud-tipo-unidade" name="id_tipo_unidade" value={form.id_tipo_unidade} onChange={updateForm}>
            <option value="">Não informado</option>
            {tiposUnidade.map((type) => <option key={type.id_tipo_unidade} value={type.id_tipo_unidade}>{type.descricao}</option>)}
          </select>
        </label>
        <label className="crud-field" htmlFor="crud-tipo-pessoa"><span>Tipo de pessoa</span><input id="crud-tipo-pessoa" name="tipo_pessoa" value={form.tipo_pessoa} onChange={updateForm} /></label>
        <label className="crud-field" htmlFor="crud-cep"><span>CEP</span><input id="crud-cep" name="cep" value={form.cep} onChange={updateForm} inputMode="numeric" /></label>
        <label className="crud-field" htmlFor="crud-turno"><span>Tipo de turno</span><input id="crud-turno" name="tipo_turno" value={form.tipo_turno} onChange={updateForm} /></label>
        <label className="crud-field" htmlFor="crud-gestao"><span>Tipo de gestão</span><input id="crud-gestao" name="tipo_gestao" value={form.tipo_gestao} onChange={updateForm} /></label>
        <label className="crud-field" htmlFor="crud-sus"><span>Vínculo ao SUS</span>
          <select id="crud-sus" name="indicador_vinculo_sus" value={form.indicador_vinculo_sus} onChange={updateForm}>
            <option value="">Não informado</option><option value="1">Sim (1)</option><option value="0">Não (0)</option>
          </select>
        </label>
      </CrudDialog> : null}
    </div>
  );
}
