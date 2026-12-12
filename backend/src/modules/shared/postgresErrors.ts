export interface SqlStateHttpMapping {
  status: number;
  message: string;
}

const genericFailure: SqlStateHttpMapping = {
  status: 500,
  message: 'Não foi possível concluir a operação.',
};

/** Mapeia SQLSTATE para uma resposta pública sem expor mensagens internas do PostgreSQL. */
export function mapSqlStateToHttp(code: unknown): SqlStateHttpMapping {
  if (typeof code !== 'string' || !/^[0-9A-Z]{5}$/.test(code)) {
    return genericFailure;
  }

  if (code === 'P0002') {
    return { status: 404, message: 'Registro gerenciado não encontrado.' };
  }
  if (code === '40001' || code === '23505' || code === '23503') {
    return { status: 409, message: 'A operação conflita com o estado atual dos dados.' };
  }
  if (code === '23502' || code === '23514' || code.startsWith('22')) {
    return { status: 400, message: 'Os dados enviados são inválidos.' };
  }
  if (code.startsWith('08')) {
    return { status: 503, message: 'O serviço de dados está temporariamente indisponível.' };
  }

  // Inclui 42501: falta de privilégio indica configuração interna e não é
  // detalhada ao cliente. A equipe deve investigar o código em log protegido.
  return genericFailure;
}
