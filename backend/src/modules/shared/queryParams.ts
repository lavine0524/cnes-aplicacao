import type { Request } from 'express';

export class QueryValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QueryValidationError';
  }
}

export function assertAllowedQueryKeys(
  query: Request['query'],
  allowedKeys: readonly string[],
): void {
  const unknownKey = Object.keys(query).find((key) => !allowedKeys.includes(key));
  if (unknownKey) {
    throw new QueryValidationError(`Parâmetro não reconhecido: ${unknownKey}.`);
  }
}

export function optionalString(
  query: Request['query'],
  key: string,
  maxLength: number,
  pattern?: RegExp,
): string | undefined {
  const rawValue = query[key];
  if (rawValue === undefined) return undefined;
  if (typeof rawValue !== 'string') {
    throw new QueryValidationError(`O parâmetro ${key} deve ter um único valor.`);
  }

  const value = rawValue.trim();
  if (value.length === 0 || value.length > maxLength || (pattern && !pattern.test(value))) {
    throw new QueryValidationError(`O parâmetro ${key} é inválido.`);
  }
  return value;
}

export function positiveInteger(
  query: Request['query'],
  key: string,
  defaultValue: number,
  maxValue: number,
): number {
  return optionalPositiveInteger(query, key, maxValue) ?? defaultValue;
}

export function optionalPositiveInteger(
  query: Request['query'],
  key: string,
  maxValue: number,
): number | undefined {
  const rawValue = optionalString(query, key, 10, /^\d+$/);
  if (rawValue === undefined) return undefined;

  const value = Number(rawValue);
  if (!Number.isSafeInteger(value) || value < 1 || value > maxValue) {
    throw new QueryValidationError(`O parâmetro ${key} deve estar entre 1 e ${maxValue}.`);
  }
  return value;
}

export function sendQueryError(response: import('express').Response, error: unknown): boolean {
  if (error instanceof QueryValidationError) {
    response.status(400).json({ error: error.message });
    return true;
  }
  return false;
}
