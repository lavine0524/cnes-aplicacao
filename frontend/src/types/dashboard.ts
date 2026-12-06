export interface Competencia {
  id_data: number;
  ano: number;
  mes: number;
}

export interface CompetenciasResponse {
  data: Competencia[];
  total: number;
}

export interface DashboardResponse {
  competencia: Competencia;
  indicadores: {
    estabelecimentos: number;
    leitos: {
      cirurgicos: number;
      clinicos: number;
      complementares: number;
    };
    consultorios: {
      clinica_basica_ambulatorial: number;
      clinica_especializada_ambulatorial: number;
      clinica_indiferenciada_ambulatorial: number;
      nao_medicos_ambulatorial: number;
      odontologia_ambulatorial: number;
    };
    estabelecimentos_por_uf: Array<{
      uf: string | null;
      quantidade: number;
    }>;
    estabelecimentos_por_tipo_unidade: Array<{
      id_tipo_unidade: number | null;
      descricao: string | null;
      quantidade: number;
    }>;
  };
}

export interface DashboardComparisonResponse {
  data: DashboardResponse[];
}
