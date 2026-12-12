export interface RegistroMesLista {
  id_estabelecimento_cnes: string;
  id_data: number;
  ano: number;
  mes: number;
  id_municipio: string;
  nome_municipio: string | null;
  sigla_uf: string | null;
  id_tipo_unidade: number | null;
  tipo_unidade: string | null;
  qtd_leito_cirurgico: number | null;
  qtd_leito_clinico: number | null;
  qtd_leito_complementar: number | null;
  qtd_consultorio_clinica_basica_ambulatorial: number | null;
  qtd_consultorio_clinica_especializada_ambulatorial: number | null;
  qtd_consultorio_clinica_indiferenciada_ambulatorial: number | null;
  qtd_consultorio_nao_medico_ambulatorial: number | null;
  qtd_consultorio_odontologia_ambulatorial: number | null;
  gerenciado_pela_aplicacao: boolean | null;
}

export type RegistroMesQuantidades = Pick<RegistroMesLista,
  | 'qtd_leito_cirurgico'
  | 'qtd_leito_clinico'
  | 'qtd_leito_complementar'
  | 'qtd_consultorio_clinica_basica_ambulatorial'
  | 'qtd_consultorio_clinica_especializada_ambulatorial'
  | 'qtd_consultorio_clinica_indiferenciada_ambulatorial'
  | 'qtd_consultorio_nao_medico_ambulatorial'
  | 'qtd_consultorio_odontologia_ambulatorial'
>;

export interface RegistrosMesResponse {
  data: RegistroMesLista[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
