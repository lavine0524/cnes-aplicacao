export interface EstabelecimentoLista {
  id_estabelecimento_cnes: string;
  tipo_pessoa: string | null;
  cep: string | null;
  id_municipio: string;
  tipo_turno: string | null;
  nome_municipio: string | null;
  sigla_uf: string | null;
  id_tipo_unidade: number | null;
  tipo_unidade: string | null;
  tipo_gestao: string | null;
  indicador_vinculo_sus: number | null;
  gerenciado_pela_aplicacao: boolean | null;
}

export interface EstabelecimentoFormulario {
  id_estabelecimento_cnes: string;
  id_municipio: string;
  tipo_pessoa: string | null;
  cep: string | null;
  id_tipo_unidade: number | null;
  tipo_turno: string | null;
  tipo_gestao: string | null;
  indicador_vinculo_sus: number | null;
}

export interface EstabelecimentosResponse {
  data: EstabelecimentoLista[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface LocalizacaoOpcao {
  id_municipio: string;
  nome_municipio: string | null;
  sigla_uf: string | null;
}

export interface LocalizacoesResponse {
  data: LocalizacaoOpcao[];
  total: number;
}

export interface TipoUnidadeOpcao {
  id_tipo_unidade: number;
  descricao: string;
}

export interface TiposUnidadeResponse {
  data: TipoUnidadeOpcao[];
  total: number;
}
