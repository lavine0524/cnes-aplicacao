import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { CrudDialog } from '../components/CrudDialog';
import { PageHeading } from '../components/PageHeading';
import { useApplicationAuth } from '../auth/AuthProvider';
import { ApiError, apiDelete, apiGet, apiPost, apiPut } from '../services/api';
import type { Competencia, CompetenciasResponse } from '../types/dashboard';
import type { LocalizacaoOpcao, LocalizacoesResponse } from '../types/estabelecimento';
import type { RegistroMesLista, RegistroMesQuantidades, RegistrosMesResponse } from '../types/registro-mes';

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

type MonthlyForm = {
  id_estabelecimento_cnes: string;
  id_data: string;
} & Record<keyof RegistroMesQuantidades, string>;

type MonthlyDialogState = { mode: 'create' } | { mode: 'edit'; item: RegistroMesLista };

const monthlyQuantityKeys: Array<keyof RegistroMesQuantidades> = [
  'qtd_leito_cirurgico',
  'qtd_leito_clinico',
  'qtd_leito_complementar',
  'qtd_consultorio_clinica_basica_ambulatorial',
  'qtd_consultorio_clinica_especializada_ambulatorial',
  'qtd_consultorio_clinica_indiferenciada_ambulatorial',
  'qtd_consultorio_nao_medico_ambulatorial',
  'qtd_consultorio_odontologia_ambulatorial',
];

function createEmptyMonthlyForm(): MonthlyForm {
  return {
    id_estabelecimento_cnes: '',
    id_data: '',
    qtd_leito_cirurgico: '0',
    qtd_leito_clinico: '0',
    qtd_leito_complementar: '0',
    qtd_consultorio_clinica_basica_ambulatorial: '0',
    qtd_consultorio_clinica_especializada_ambulatorial: '0',
    qtd_consultorio_clinica_indiferenciada_ambulatorial: '0',
    qtd_consultorio_nao_medico_ambulatorial: '0',
    qtd_consultorio_odontologia_ambulatorial: '0',
  };
}

function monthlyExpectedState(item: RegistroMesLista): RegistroMesQuantidades {
  return Object.fromEntries(monthlyQuantityKeys.map((key) => [key, item[key]])) as RegistroMesQuantidades;
}

function monthlyNewState(form: MonthlyForm): RegistroMesQuantidades {
  return Object.fromEntries(monthlyQuantityKeys.map((key) => {
    const rawValue = form[key];
    return [key, rawValue === '' ? null : Number(rawValue)];
  })) as RegistroMesQuantidades;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return `A API respondeu com erro HTTP ${error.status}. Confira se o backend local está funcionando.`;
  if (error instanceof TypeError) return 'Não foi possível acessar a API. Confira se o backend local está iniciado.';
  return 'Ocorreu um erro ao consultar os registros mensais. Tente novamente.';
}

function mutationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof TypeError) return 'Não foi possível acessar a API. Confira se o backend local está iniciado.';
  return 'Não foi possível concluir a operação. Tente novamente.';
}

function formatCompetence(ano: number, mes: number) {
  return `${String(mes).padStart(2, '0')}/${ano}`;
}

function displayQuantity(value: number | null) {
  return value === null ? '—' : numberFormatter.format(value);
}

export function RegistrosMensaisPage() {
  const auth = useApplicationAuth();
  const crudUiEnabled = import.meta.env.DEV || (auth.configured && auth.authenticated && auth.authorized);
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
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [dialog, setDialog] = useState<MonthlyDialogState | null>(null);
  const [form, setForm] = useState<MonthlyForm>(createEmptyMonthlyForm);
  const [mutationBusy, setMutationBusy] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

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
  }, [query, refreshVersion]);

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

  function openCreateDialog() {
    setForm(createEmptyMonthlyForm());
    setMutationError(null);
    setSuccessMessage(null);
    setDialog({ mode: 'create' });
  }

  function openEditDialog(item: RegistroMesLista) {
    const expected = monthlyExpectedState(item);
    setForm({
      id_estabelecimento_cnes: item.id_estabelecimento_cnes,
      id_data: String(item.id_data),
      ...Object.fromEntries(monthlyQuantityKeys.map((key) => [key, expected[key] === null ? '' : String(expected[key])])) as Record<keyof RegistroMesQuantidades, string>,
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

  async function submitMonthly(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog) return;
    if (dialog.mode === 'create' && !/^\d{7}$/.test(form.id_estabelecimento_cnes)) {
      setMutationError('O CNES deve conter exatamente 7 dígitos.');
      return;
    }
    if (dialog.mode === 'create' && (!/^\d+$/.test(form.id_data) || Number(form.id_data) <= 0 || Number(form.id_data) > 2_147_483_647)) {
      setMutationError('Selecione uma competência válida.');
      return;
    }
    for (const key of monthlyQuantityKeys) {
      const value = form[key];
      if (value !== '' && (!/^\d+$/.test(value) || Number(value) > 2_147_483_647)) {
        setMutationError('As quantidades devem ser inteiros não negativos dentro do limite do PostgreSQL.');
        return;
      }
    }

    const novos = monthlyNewState(form);
    setMutationBusy(true);
    setMutationError(null);
    try {
      if (dialog.mode === 'create') {
        await apiPost('registros-mes', {
          id_estabelecimento_cnes: form.id_estabelecimento_cnes,
          id_data: Number(form.id_data),
          ...novos,
        }, import.meta.env.DEV ? undefined : await auth.getAccessToken());
        setSuccessMessage(`Registro mensal de ${form.id_estabelecimento_cnes}, competência ${form.id_data}, cadastrado com sucesso.`);
      } else {
        await apiPut(`registros-mes/${encodeURIComponent(dialog.item.id_estabelecimento_cnes)}/${dialog.item.id_data}`, {
          esperado: monthlyExpectedState(dialog.item),
          novos,
        }, import.meta.env.DEV ? undefined : await auth.getAccessToken());
        setSuccessMessage(`Registro mensal de ${dialog.item.id_estabelecimento_cnes}, competência ${dialog.item.id_data}, atualizado com sucesso.`);
      }
      setDialog(null);
      setRefreshVersion((version) => version + 1);
    } catch (error) {
      setMutationError(mutationErrorMessage(error));
    } finally {
      setMutationBusy(false);
    }
  }

  async function deleteMonthly(item: RegistroMesLista) {
    if (item.gerenciado_pela_aplicacao !== true) return;
    const confirmed = window.confirm(
      `Excluir o registro CNES ${item.id_estabelecimento_cnes} da competência ${formatCompetence(item.ano, item.mes)}? Esta ação não pode ser desfeita.`,
    );
    if (!confirmed) return;

    setMutationBusy(true);
    setMutationError(null);
    setSuccessMessage(null);
    try {
      await apiDelete(`registros-mes/${encodeURIComponent(item.id_estabelecimento_cnes)}/${item.id_data}`, {
        esperado: monthlyExpectedState(item),
      }, import.meta.env.DEV ? undefined : await auth.getAccessToken());
      setSuccessMessage(`Registro mensal de ${item.id_estabelecimento_cnes}, competência ${formatCompetence(item.ano, item.mes)}, excluído com sucesso.`);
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
      <PageHeading eyebrow="SÉRIE MENSAL CNES" title="Registros mensais" description="Consulte os quantitativos de leitos e consultórios por estabelecimento e competência." />
      <section className="content-panel establishments-panel monthly-records-panel">
        <div className="establishments-panel__heading crud-panel-heading">
          <div className="panel-heading__title-group">
            <div className="panel-heading__icon"><Icon name="pulse" size={19} /></div>
            <div><h2>Consulta de registros por competência</h2><p>Cada linha representa um CNES em um mês. As competências não são somadas entre si.</p></div>
          </div>
          {crudUiEnabled ? <button className="button button--primary" type="button" onClick={openCreateDialog}>Adicionar registro mensal</button> : null}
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
          {successMessage ? <p className="crud-feedback crud-feedback--success" role="status">{successMessage}</p> : null}
          {mutationError && !dialog ? <p className="crud-feedback crud-feedback--error" role="alert">{mutationError}</p> : null}
          {error ? <div className="results-message results-message--error" role="alert"><Icon name="pulse" size={18} /><span>{error}</span></div> : null}
          <div className="results-toolbar">
            <span className="results-count" aria-live="polite">{loading ? 'Carregando resultados…' : `Mostrando ${numberFormatter.format(firstResult)}–${numberFormatter.format(lastResult)} de ${numberFormatter.format(total)} resultados`}</span>
            <label className="page-size-control" htmlFor="records-page-size"><span>Por página</span><select id="records-page-size" value={query.pageSize} onChange={changePageSize} disabled={loading}>{pageSizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
          </div>
          <div className="establishments-table-wrap monthly-records-table-wrap" aria-busy={loading}>
            <table className="establishments-table monthly-records-table">
              <thead>
                <tr><th rowSpan={2} scope="col">Competência</th><th rowSpan={2} scope="col">Código CNES</th><th rowSpan={2} scope="col">Município</th><th rowSpan={2} scope="col">UF</th><th rowSpan={2} scope="col">Tipo de unidade</th><th colSpan={3} scope="colgroup">Leitos</th><th colSpan={5} scope="colgroup">Consultórios</th>{crudUiEnabled ? <th rowSpan={2} scope="col">Ações</th> : null}</tr>
                <tr><th scope="col">Cirúrgicos</th><th scope="col">Clínicos</th><th scope="col">Complementares</th>{quantityColumns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}</tr>
              </thead>
              <tbody>
                {loading ? <tr><td className="table-state-cell" colSpan={crudUiEnabled ? 14 : 13}><span className="loading-spinner" /> Consultando registros mensais…</td></tr> : null}
                {!loading && !error && result?.data.map((item) => <tr key={`${item.id_data}-${item.id_estabelecimento_cnes}`}>
                  <td><span className="competence-value">{formatCompetence(item.ano, item.mes)}</span></td>
                  <td><span className="cnes-value">{item.id_estabelecimento_cnes}</span></td>
                  <td><span className="municipio-value">{item.nome_municipio ?? '—'}</span><small className="municipio-code">{item.id_municipio}</small></td>
                  <td><span className="uf-badge">{item.sigla_uf ?? '—'}</span></td>
                  <td className="unit-type-cell">{item.tipo_unidade ?? '—'}</td>
                  <td className="quantity-cell">{displayQuantity(item.qtd_leito_cirurgico)}</td><td className="quantity-cell">{displayQuantity(item.qtd_leito_clinico)}</td><td className="quantity-cell">{displayQuantity(item.qtd_leito_complementar)}</td>
                  {quantityColumns.map((column) => <td className="quantity-cell" key={column.key}>{displayQuantity(item[column.key] as number | null)}</td>)}
                  {crudUiEnabled ? <td className="crud-actions-cell">
                    {item.gerenciado_pela_aplicacao === true ? <div className="crud-row-actions">
                      <button className="button button--quiet" type="button" onClick={() => openEditDialog(item)} disabled={mutationBusy}>Editar</button>
                      <button className="button button--danger-quiet" type="button" onClick={() => void deleteMonthly(item)} disabled={mutationBusy}>Excluir</button>
                    </div> : <span className="managed-readonly">{item.gerenciado_pela_aplicacao === false ? 'Original' : 'Não verificado'}</span>}
                  </td> : null}
                </tr>)}
                {!loading && !error && result?.data.length === 0 ? <tr><td className="table-state-cell" colSpan={crudUiEnabled ? 14 : 13}><div className="table-empty-state"><Icon name="pulse" size={22} /><strong>Nenhum registro mensal encontrado</strong><span>Altere os filtros ou limpe a pesquisa para tentar novamente.</span></div></td></tr> : null}
                {!loading && error ? <tr><td className="table-state-cell" colSpan={crudUiEnabled ? 14 : 13}><div className="table-empty-state"><strong>Os resultados não puderam ser carregados</strong><span>Confira a conexão com o backend e tente novamente.</span></div></td></tr> : null}
              </tbody>
            </table>
          </div>
          <div className="pagination-bar"><span className="pagination-page">Página {totalPages === 0 ? 0 : pagination?.page ?? query.page} de {totalPages}</span><div className="pagination-actions">
            <button className="button button--pagination" type="button" onClick={() => setQuery((current) => ({ ...current, page: Math.max(1, current.page - 1) }))} disabled={loading || query.page <= 1}>Anterior</button>
            <button className="button button--pagination" type="button" onClick={() => setQuery((current) => ({ ...current, page: current.page + 1 }))} disabled={loading || totalPages === 0 || query.page >= totalPages}>Próxima</button>
          </div></div>
        </div>
      </section>
      {dialog ? <CrudDialog
        title={dialog.mode === 'create' ? 'Adicionar registro mensal' : `Editar ${dialog.item.id_estabelecimento_cnes} · ${formatCompetence(dialog.item.ano, dialog.item.mes)}`}
        description="Cada registro pertence a um único estabelecimento e uma única competência."
        submitLabel={dialog.mode === 'create' ? 'Cadastrar' : 'Salvar alterações'}
        busy={mutationBusy}
        error={mutationError}
        onClose={() => { if (!mutationBusy) { setDialog(null); setMutationError(null); } }}
        onSubmit={submitMonthly}
      >
        {dialog.mode === 'create' ? <>
          <label className="crud-field" htmlFor="monthly-cnes"><span>Código CNES gerenciado pela aplicação <b>*</b></span>
            <input id="monthly-cnes" name="id_estabelecimento_cnes" value={form.id_estabelecimento_cnes} onChange={updateForm} inputMode="numeric" maxLength={7} pattern="[0-9]{7}" required />
            <small>O estabelecimento precisa ter sido cadastrado pela aplicação.</small>
          </label>
          <label className="crud-field" htmlFor="monthly-competence"><span>Competência <b>*</b></span>
            <select id="monthly-competence" name="id_data" value={form.id_data} onChange={updateForm} required>
              <option value="">Selecione uma competência</option>
              {competencias.map((item) => <option key={item.id_data} value={item.id_data}>{formatCompetence(item.ano, item.mes)} (ID {item.id_data})</option>)}
            </select>
          </label>
        </> : <div className="crud-readonly-key crud-readonly-key--wide"><span>Chave do registro</span><strong>CNES {dialog.item.id_estabelecimento_cnes} · {formatCompetence(dialog.item.ano, dialog.item.mes)} (ID {dialog.item.id_data})</strong></div>}
        <div className="crud-form-grid crud-form-grid--quantities">
          {[
            { key: 'qtd_leito_cirurgico', label: 'Leitos cirúrgicos' },
            { key: 'qtd_leito_clinico', label: 'Leitos clínicos' },
            { key: 'qtd_leito_complementar', label: 'Leitos complementares' },
            { key: 'qtd_consultorio_clinica_basica_ambulatorial', label: 'Consultórios de clínica básica' },
            { key: 'qtd_consultorio_clinica_especializada_ambulatorial', label: 'Consultórios de clínica especializada' },
            { key: 'qtd_consultorio_clinica_indiferenciada_ambulatorial', label: 'Consultórios de clínica indiferenciada' },
            { key: 'qtd_consultorio_nao_medico_ambulatorial', label: 'Consultórios não médicos' },
            { key: 'qtd_consultorio_odontologia_ambulatorial', label: 'Consultórios de odontologia' },
          ].map(({ key, label }) => <label className="crud-field" htmlFor={`monthly-${key}`} key={key}>
            <span>{label}</span>
            <input id={`monthly-${key}`} name={key} type="number" min="0" max="2147483647" step="1" value={form[key as keyof RegistroMesQuantidades]} onChange={updateForm} />
          </label>)}
        </div>
      </CrudDialog> : null}
    </div>
  );
}
