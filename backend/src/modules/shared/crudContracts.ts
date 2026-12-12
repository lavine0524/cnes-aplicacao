export type PostgreSqlIntegerValue = number | string;
export type NullablePostgreSqlIntegerValue = PostgreSqlIntegerValue | null;
export type NullableTextValue = string | null;

export interface CreateEstabelecimentoInput {
  id_estabelecimento_cnes: string;
  id_municipio: string;
  tipo_pessoa?: NullableTextValue;
  cep?: NullableTextValue;
  id_tipo_unidade?: NullablePostgreSqlIntegerValue;
  tipo_turno?: NullableTextValue;
  tipo_gestao?: NullableTextValue;
  indicador_vinculo_sus?: NullablePostgreSqlIntegerValue;
}

/** Estado editável enviado como esperado e também como novos valores. */
export interface EstabelecimentoExpectedState {
  id_municipio: string;
  tipo_pessoa: NullableTextValue;
  cep: NullableTextValue;
  id_tipo_unidade: NullablePostgreSqlIntegerValue;
  tipo_turno: NullableTextValue;
  tipo_gestao: NullableTextValue;
  indicador_vinculo_sus: NullablePostgreSqlIntegerValue;
}

export interface UpdateEstabelecimentoInput {
  esperado: EstabelecimentoExpectedState;
  novos: EstabelecimentoExpectedState;
}

export interface DeleteEstabelecimentoInput {
  esperado: EstabelecimentoExpectedState;
}

export interface CreateRegistroMesInput {
  id_estabelecimento_cnes: string;
  id_data: PostgreSqlIntegerValue;
  qtd_leito_cirurgico?: NullablePostgreSqlIntegerValue;
  qtd_leito_clinico?: NullablePostgreSqlIntegerValue;
  qtd_leito_complementar?: NullablePostgreSqlIntegerValue;
  qtd_consultorio_clinica_basica_ambulatorial?: NullablePostgreSqlIntegerValue;
  qtd_consultorio_clinica_especializada_ambulatorial?: NullablePostgreSqlIntegerValue;
  qtd_consultorio_clinica_indiferenciada_ambulatorial?: NullablePostgreSqlIntegerValue;
  qtd_consultorio_nao_medico_ambulatorial?: NullablePostgreSqlIntegerValue;
  qtd_consultorio_odontologia_ambulatorial?: NullablePostgreSqlIntegerValue;
}

export interface RegistroMesExpectedState {
  qtd_leito_cirurgico: NullablePostgreSqlIntegerValue;
  qtd_leito_clinico: NullablePostgreSqlIntegerValue;
  qtd_leito_complementar: NullablePostgreSqlIntegerValue;
  qtd_consultorio_clinica_basica_ambulatorial: NullablePostgreSqlIntegerValue;
  qtd_consultorio_clinica_especializada_ambulatorial: NullablePostgreSqlIntegerValue;
  qtd_consultorio_clinica_indiferenciada_ambulatorial: NullablePostgreSqlIntegerValue;
  qtd_consultorio_nao_medico_ambulatorial: NullablePostgreSqlIntegerValue;
  qtd_consultorio_odontologia_ambulatorial: NullablePostgreSqlIntegerValue;
}

export interface UpdateRegistroMesInput {
  esperado: RegistroMesExpectedState;
  novos: RegistroMesExpectedState;
}

export interface DeleteRegistroMesInput {
  esperado: RegistroMesExpectedState;
}

export class CrudValidationError extends Error {
  readonly field?: string;

  constructor(message: string, field?: string) {
    super(message);
    this.name = 'CrudValidationError';
    this.field = field;
  }
}

const establishmentCreateFields = [
  'id_estabelecimento_cnes', 'id_municipio', 'tipo_pessoa', 'cep',
  'id_tipo_unidade', 'tipo_turno', 'tipo_gestao', 'indicador_vinculo_sus',
] as const;
const establishmentEditableFields = [
  'id_municipio', 'tipo_pessoa', 'cep', 'id_tipo_unidade',
  'tipo_turno', 'tipo_gestao', 'indicador_vinculo_sus',
] as const;
const monthlyQuantityFields = [
  'qtd_leito_cirurgico',
  'qtd_leito_clinico',
  'qtd_leito_complementar',
  'qtd_consultorio_clinica_basica_ambulatorial',
  'qtd_consultorio_clinica_especializada_ambulatorial',
  'qtd_consultorio_clinica_indiferenciada_ambulatorial',
  'qtd_consultorio_nao_medico_ambulatorial',
  'qtd_consultorio_odontologia_ambulatorial',
] as const;
const monthlyCreateFields = [
  'id_estabelecimento_cnes', 'id_data', ...monthlyQuantityFields,
] as const;
const POSTGRES_INTEGER_MIN = -2_147_483_648;
const POSTGRES_INTEGER_MAX = 2_147_483_647;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertObject(value: unknown, field: string): asserts value is Record<string, unknown> {
  if (!isRecord(value)) {
    throw new CrudValidationError('Deve ser um objeto JSON.', field);
  }
}

function hasOwn(value: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function validateObjectFields(
  value: unknown,
  field: string,
  allowed: readonly string[],
  required: readonly string[],
): Record<string, unknown> {
  assertObject(value, field);
  const unknownField = Object.keys(value).find((key) => !allowed.includes(key));
  if (unknownField) {
    throw new CrudValidationError('Campo não permitido.', `${field}.${unknownField}`);
  }
  const missingField = required.find((key) => !hasOwn(value, key));
  if (missingField) {
    throw new CrudValidationError('Campo obrigatório ausente.', `${field}.${missingField}`);
  }
  return value;
}

function validateText(value: unknown, field: string, nullable: boolean): void {
  if (value === null && nullable) return;
  if (typeof value !== 'string') {
    throw new CrudValidationError('Deve ser texto' + (nullable ? ' ou null.' : '.'), field);
  }
}

function validateInteger(
  value: unknown,
  field: string,
  options: { nullable?: boolean; nonNegative?: boolean; binary?: boolean; positive?: boolean } = {},
): void {
  if (value === null && options.nullable) return;

  let numericValue: number;
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      throw new CrudValidationError('Deve ser um inteiro.', field);
    }
    numericValue = value;
  } else if (typeof value === 'string' && /^-?[0-9]+$/.test(value) && value.length <= 11) {
    numericValue = Number(value);
  } else {
    throw new CrudValidationError('Deve ser um inteiro PostgreSQL válido.', field);
  }

  if (
    !Number.isSafeInteger(numericValue)
    || numericValue < POSTGRES_INTEGER_MIN
    || numericValue > POSTGRES_INTEGER_MAX
  ) {
    throw new CrudValidationError('Inteiro fora dos limites do PostgreSQL.', field);
  }
  if (options.positive && numericValue <= 0) {
    throw new CrudValidationError('Deve ser um inteiro positivo.', field);
  }
  if (options.nonNegative && numericValue < 0) {
    throw new CrudValidationError('Não pode ser negativo.', field);
  }
  if (options.binary && numericValue !== 0 && numericValue !== 1) {
    throw new CrudValidationError('Deve ser 0, 1 ou null.', field);
  }
}

function validateCnes(value: unknown, field: string): void {
  if (typeof value !== 'string' || !/^\d{7}$/.test(value)) {
    throw new CrudValidationError('CNES deve conter exatamente 7 dígitos como texto.', field);
  }
}

function validateMunicipio(value: unknown, field: string): void {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new CrudValidationError('Código municipal deve conter somente dígitos como texto.', field);
  }
}

function validateEstablishmentState(value: unknown, field: string): EstabelecimentoExpectedState {
  const record = validateObjectFields(value, field, establishmentEditableFields, establishmentEditableFields);
  validateMunicipio(record.id_municipio, `${field}.id_municipio`);
  for (const key of ['tipo_pessoa', 'cep', 'tipo_turno', 'tipo_gestao'] as const) {
    validateText(record[key], `${field}.${key}`, true);
  }
  validateInteger(record.id_tipo_unidade, `${field}.id_tipo_unidade`, { nullable: true });
  validateInteger(record.indicador_vinculo_sus, `${field}.indicador_vinculo_sus`, {
    nullable: true,
    binary: true,
  });
  return record as unknown as EstabelecimentoExpectedState;
}

function validateMonthlyState(value: unknown, field: string): RegistroMesExpectedState {
  const record = validateObjectFields(value, field, monthlyQuantityFields, monthlyQuantityFields);
  for (const key of monthlyQuantityFields) {
    validateInteger(record[key], `${field}.${key}`, { nullable: true, nonNegative: true });
  }
  return record as unknown as RegistroMesExpectedState;
}

export function validateCreateEstabelecimento(value: unknown): CreateEstabelecimentoInput {
  const record = validateObjectFields(
    value,
    'dados',
    establishmentCreateFields,
    ['id_estabelecimento_cnes', 'id_municipio'],
  );
  validateCnes(record.id_estabelecimento_cnes, 'dados.id_estabelecimento_cnes');
  validateMunicipio(record.id_municipio, 'dados.id_municipio');
  for (const key of ['tipo_pessoa', 'cep', 'tipo_turno', 'tipo_gestao'] as const) {
    if (hasOwn(record, key)) validateText(record[key], `dados.${key}`, true);
  }
  if (hasOwn(record, 'id_tipo_unidade')) {
    validateInteger(record.id_tipo_unidade, 'dados.id_tipo_unidade', { nullable: true });
  }
  if (hasOwn(record, 'indicador_vinculo_sus')) {
    validateInteger(record.indicador_vinculo_sus, 'dados.indicador_vinculo_sus', {
      nullable: true,
      binary: true,
    });
  }
  return record as unknown as CreateEstabelecimentoInput;
}

export function validateUpdateEstabelecimento(value: unknown): UpdateEstabelecimentoInput {
  const record = validateObjectFields(value, 'body', ['esperado', 'novos'], ['esperado', 'novos']);
  return {
    esperado: validateEstablishmentState(record.esperado, 'esperado'),
    novos: validateEstablishmentState(record.novos, 'novos'),
  };
}

export function validateDeleteEstabelecimento(value: unknown): DeleteEstabelecimentoInput {
  const record = validateObjectFields(value, 'body', ['esperado'], ['esperado']);
  return { esperado: validateEstablishmentState(record.esperado, 'esperado') };
}

export function validateCreateRegistroMes(value: unknown): CreateRegistroMesInput {
  const record = validateObjectFields(
    value,
    'dados',
    monthlyCreateFields,
    ['id_estabelecimento_cnes', 'id_data'],
  );
  validateCnes(record.id_estabelecimento_cnes, 'dados.id_estabelecimento_cnes');
  validateInteger(record.id_data, 'dados.id_data', { positive: true });
  for (const key of monthlyQuantityFields) {
    if (hasOwn(record, key)) {
      validateInteger(record[key], `dados.${key}`, { nullable: true, nonNegative: true });
    }
  }
  return record as unknown as CreateRegistroMesInput;
}

export function validateUpdateRegistroMes(value: unknown): UpdateRegistroMesInput {
  const record = validateObjectFields(value, 'body', ['esperado', 'novos'], ['esperado', 'novos']);
  return {
    esperado: validateMonthlyState(record.esperado, 'esperado'),
    novos: validateMonthlyState(record.novos, 'novos'),
  };
}

export function validateDeleteRegistroMes(value: unknown): DeleteRegistroMesInput {
  const record = validateObjectFields(value, 'body', ['esperado'], ['esperado']);
  return { esperado: validateMonthlyState(record.esperado, 'esperado') };
}

export function validateCnesRouteParameter(value: unknown): string {
  validateCnes(value, 'cnes');
  return value as string;
}

export function validateIdDataRouteParameter(value: unknown): number {
  validateInteger(value, 'id_data', { positive: true });
  return Number(value);
}
