import { pool } from '../../config/database';

export class CompetencyNotFoundError extends Error {
  constructor() {
    super('Uma ou mais competências informadas não existem.');
    this.name = 'CompetencyNotFoundError';
  }
}

export async function getLatestCompetencyId(): Promise<number | null> {
  const result = await pool.query(
    `SELECT id_data
     FROM public.data_competencia
     ORDER BY ano DESC, mes DESC, id_data DESC
     LIMIT 1`,
  );
  return result.rows[0]?.id_data ?? null;
}

export async function getDashboardForCompetencies(ids: number[]) {
  const metricsResult = await pool.query(
    `SELECT
       dc.id_data,
       dc.ano,
       dc.mes,
       COUNT(DISTINCT rm.id_estabelecimento_cnes)::integer AS estabelecimentos,
       COALESCE(SUM(rm.qtd_leito_cirurgico), 0)::float8 AS leitos_cirurgicos,
       COALESCE(SUM(rm.qtd_leito_clinico), 0)::float8 AS leitos_clinicos,
       COALESCE(SUM(rm.qtd_leito_complementar), 0)::float8 AS leitos_complementares,
       COALESCE(SUM(rm.qtd_consultorio_clinica_basica_ambulatorial), 0)::float8 AS consultorios_clinica_basica,
       COALESCE(SUM(rm.qtd_consultorio_clinica_especializada_ambulatorial), 0)::float8 AS consultorios_clinica_especializada,
       COALESCE(SUM(rm.qtd_consultorio_clinica_indiferenciada_ambulatorial), 0)::float8 AS consultorios_clinica_indiferenciada,
       COALESCE(SUM(rm.qtd_consultorio_nao_medico_ambulatorial), 0)::float8 AS consultorios_nao_medicos,
       COALESCE(SUM(rm.qtd_consultorio_odontologia_ambulatorial), 0)::float8 AS consultorios_odontologia
     FROM public.data_competencia dc
     LEFT JOIN public.registro_mes rm ON rm.id_data = dc.id_data
     WHERE dc.id_data = ANY($1::integer[])
     GROUP BY dc.id_data, dc.ano, dc.mes`,
    [ids],
  );

  const foundIds = new Set<number>(metricsResult.rows.map((row) => Number(row.id_data)));
  if (ids.some((id) => !foundIds.has(id))) {
    throw new CompetencyNotFoundError();
  }

  // As relações usadas nos agrupamentos são 1:1 por suas chaves primárias.
  // COUNT(DISTINCT) também protege a quantidade de estabelecimentos de duplicações.
  const ufResult = await pool.query(
    `SELECT rm.id_data, l.sigla_uf, COUNT(DISTINCT rm.id_estabelecimento_cnes)::integer AS quantidade
     FROM public.registro_mes rm
     INNER JOIN public.estabelecimento e
       ON e.id_estabelecimento_cnes = rm.id_estabelecimento_cnes
     INNER JOIN public.localizacao l ON l.id_municipio = e.id_municipio
     WHERE rm.id_data = ANY($1::integer[])
     GROUP BY rm.id_data, l.sigla_uf
     ORDER BY rm.id_data, l.sigla_uf NULLS LAST`,
    [ids],
  );

  const typeResult = await pool.query(
    `SELECT rm.id_data, e.id_tipo_unidade, tu.descricao,
            COUNT(DISTINCT rm.id_estabelecimento_cnes)::integer AS quantidade
     FROM public.registro_mes rm
     INNER JOIN public.estabelecimento e
       ON e.id_estabelecimento_cnes = rm.id_estabelecimento_cnes
     LEFT JOIN public.tipo_unidade tu ON tu.id_tipo_unidade = e.id_tipo_unidade
     WHERE rm.id_data = ANY($1::integer[])
     GROUP BY rm.id_data, e.id_tipo_unidade, tu.descricao
     ORDER BY rm.id_data, tu.descricao NULLS LAST, e.id_tipo_unidade NULLS LAST`,
    [ids],
  );

  const ufByCompetency = new Map<number, Array<{ uf: string | null; quantidade: number }>>();
  for (const row of ufResult.rows) {
    const idData = Number(row.id_data);
    const group = ufByCompetency.get(idData) ?? [];
    group.push({ uf: row.sigla_uf, quantidade: Number(row.quantidade) });
    ufByCompetency.set(idData, group);
  }

  const typeByCompetency = new Map<
    number,
    Array<{ id_tipo_unidade: number | null; descricao: string | null; quantidade: number }>
  >();
  for (const row of typeResult.rows) {
    const idData = Number(row.id_data);
    const group = typeByCompetency.get(idData) ?? [];
    group.push({
      id_tipo_unidade: row.id_tipo_unidade === null ? null : Number(row.id_tipo_unidade),
      descricao: row.descricao,
      quantidade: Number(row.quantidade),
    });
    typeByCompetency.set(idData, group);
  }

  const metricsByCompetency = new Map<number, (typeof metricsResult.rows)[number]>();
  for (const row of metricsResult.rows) {
    metricsByCompetency.set(Number(row.id_data), row);
  }

  return ids.map((idData) => {
    const row = metricsByCompetency.get(idData)!;
    return {
      competencia: {
        id_data: idData,
        ano: Number(row.ano),
        mes: Number(row.mes),
      },
      indicadores: {
        estabelecimentos: Number(row.estabelecimentos),
        leitos: {
          cirurgicos: Number(row.leitos_cirurgicos),
          clinicos: Number(row.leitos_clinicos),
          complementares: Number(row.leitos_complementares),
        },
        consultorios: {
          clinica_basica_ambulatorial: Number(row.consultorios_clinica_basica),
          clinica_especializada_ambulatorial: Number(row.consultorios_clinica_especializada),
          clinica_indiferenciada_ambulatorial: Number(row.consultorios_clinica_indiferenciada),
          nao_medicos_ambulatorial: Number(row.consultorios_nao_medicos),
          odontologia_ambulatorial: Number(row.consultorios_odontologia),
        },
        estabelecimentos_por_uf: ufByCompetency.get(idData) ?? [],
        estabelecimentos_por_tipo_unidade: typeByCompetency.get(idData) ?? [],
      },
    };
  });
}
