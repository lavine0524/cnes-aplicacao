# Arquitetura técnica — aplicação CNES

## Componentes e responsabilidades

```text
Navegador (React)
    │ GET público; mutações com bearer Auth0
    ▼
Desenvolvimento: Vite proxy ──► Express em 127.0.0.1:3000; produção: Vercel ── VITE_API_URL ──► Express no Render
                                                │ routers por módulo
                                                ▼
                                      pool centralizado (pg)
                                                │ SELECT/consultas de função parametrizadas
                                                ▼
                                 PostgreSQL Neon: dev-aplicacao
```

### Frontend

- `src/app/App.tsx` registra as quatro rotas e o layout compartilhado.
- `src/components/AppShell.tsx` e `Sidebar.tsx` exibem cabeçalho, menu e navegação adaptada ao menu móvel.
- `src/pages/` contém as páginas do Dashboard, Estabelecimentos, Registros Mensais e Comparação.
- `src/components/` guarda cartões e gráficos reutilizáveis. Os componentes de gráficos carregam com `React.lazy` nas páginas que usam Recharts.
- `src/services/api.ts` centraliza GET e mutações, usa `/api` no desenvolvimento e a origem `VITE_API_URL` no build de produção; access tokens acompanham somente mutações.
- `src/auth/AuthProvider.tsx` integra a SPA ao Auth0 com PKCE e cache em memória.
- `src/types/` define os formatos esperados das respostas da API.
- `src/styles/global.css` contém o tema e breakpoints de layout.

`VITE_API_URL` é público por natureza no bundle do navegador e deve conter apenas a origem HTTP do backend, nunca uma URL de conexão PostgreSQL.

### Backend

- `src/server.ts` valida `PORT`; o host é configurado por `HOST` e usa `127.0.0.1` por padrão local.
- `src/app.ts` configura JSON e monta os routers sob `/api`.
- `src/config/database.ts` carrega `backend/.env` a partir do diretório de trabalho, cria o pool SSL e mantém modos de escrita separados: local de validação e produção, esta última desligada por padrão e condicionada a branch, endpoint, usuário, banco e grants mínimos.
- `src/middleware/crudAuthorization.ts` valida bearer JWT Auth0 (RS256, issuer e audience), autoriza uma allowlist de `sub` e limita mutações por usuário.
- `src/config/crudSecurityPolicy.ts` valida estaticamente a configuração exigida pelo modo CRUD de produção sem conectar ao banco.
- `src/modules/` separa rotas por domínio. `dashboard/service.ts` contém as agregações; os outros módulos consultam listagens e referências.
- `src/modules/shared/queryParams.ts` valida os parâmetros e converte erros de validação em HTTP 400.

As consultas montam somente os trechos estruturais de SQL a partir de filtros conhecidos. Os valores recebidos são enviados como parâmetros `$1`, `$2` etc. e não concatenados nos valores SQL. Limites, formato e chaves permitidas são verificados antes da consulta.

O arquivo `.env` é carregado por `process.cwd()`. Por isso, inicie o backend com o diretório atual em `backend/`, por exemplo usando `cd backend` antes de `npm.cmd start`.

## Fluxo de dados

1. A página carrega parâmetros e/ou competências por `apiGet`.
2. A página mantém os filtros no estado React e cria uma query string com `URLSearchParams`.
3. Em desenvolvimento, o navegador solicita `/api/...` à origem do Vite e o proxy encaminha a requisição para `VITE_API_URL`.
4. Para mutações, Express exige o bearer token Auth0 e o `sub` autorizado antes de validar o payload.
5. A API responde JSON; a interface mostra carregamento, dados, erro ou resultado vazio conforme o caso.

Os dados de estabelecimento retornados ao navegador omitem `cpf_cnpj`. Os campos de identificador CNES e município são convertidos para texto nas consultas quando necessário e tipados como `string` na interface.

## Banco e relacionamentos consultados

As tabelas são lidas no schema `public`:

- `data_competencia(id_data, ano, mes)` — chave primária `id_data`.
- `estabelecimento(id_estabelecimento_cnes, ..., id_tipo_unidade, id_municipio, ...)` — chave primária CNES; chaves estrangeiras para tipo de unidade e localização.
- `localizacao(id_municipio, nome_municipio, sigla_uf)` — chave primária `id_municipio`.
- `tipo_unidade(id_tipo_unidade, descricao)` — chave primária `id_tipo_unidade`.
- `registro_mes(id_data, id_estabelecimento_cnes, quantidades...)` — chave primária composta (`id_data`, `id_estabelecimento_cnes`), com chaves estrangeiras para competência e estabelecimento.

As consultas de registros mensais juntam `registro_mes` a `estabelecimento`, `localizacao`, `data_competencia` e, por `LEFT JOIN`, `tipo_unidade`. A listagem de estabelecimentos também une localização e tipo. Os endpoints de localidades, tipos e competências consultam somente suas respectivas tabelas.

## Indicadores e consultas principais

### Dashboard (`GET /api/dashboard`)

Sem `id_data`, o serviço escolhe a competência mais recente ordenando ano, mês e ID em ordem decrescente. A consulta agregada limita-se àquela competência:

- estabelecimentos: `COUNT(DISTINCT id_estabelecimento_cnes)`;
- leitos e consultórios: `SUM` por categoria, com `COALESCE(..., 0)` para resultado nulo;
- distribuição por UF e tipo de unidade: `COUNT(DISTINCT CNES)` agrupado por competência e categoria.

### Comparação (`GET /api/dashboard/comparacao?competencias=...`)

A rota aceita 2 a 249 IDs positivos e únicos. O serviço busca cada ID separadamente no agrupamento, mapeia as métricas e devolve um item por competência no mesmo array, sem agregar competências entre si. Para cada item, aplica as mesmas regras do dashboard. A tabela do frontend calcula a diferença numérica de cada linha em relação ao item anterior da seleção. Essa subtração é descritiva; a interface esclarece que não interpreta automaticamente capacidade, crescimento ou redução.

### Estabelecimentos e registros mensais

As listagens executam consulta de contagem e consulta dos dados com `LIMIT`/`OFFSET` parametrizados. O `pageSize` padrão é 20 e o máximo é 100. A rota mensal filtra `id_data` ou o par `ano`/`mes`, além de CNES (prefixo), município e UF. Cada linha continua no contexto de seu `id_data`; nenhuma soma entre meses ocorre na listagem.

## Contratos HTTP

Todos os caminhos abaixo têm prefixo `/api`. GET permanece público; as mutações ficam registradas, mas respondem 404 enquanto o modo de escrita não estiver validado e habilitado.

| Rota | Resposta / parâmetros aceitos |
|---|---|
| `/health` | `200 { status: "ok" }`, sem consulta ao banco. |
| `/db-health` | Endpoint de diagnóstico temporário, disponível somente se explicitamente habilitado fora de produção; retorna status e dados de conexão não secretos. |
| `/auth/session` | Quando Auth0 está configurado, valida bearer token e retorna somente `authenticated` e `authorized`; não expõe o `sub`. |
| `/localizacoes` | `{ data, total }`; filtros opcionais `municipio` e `uf`. |
| `/tipos-unidade` | `{ data, total }`. |
| `/competencias` | `{ data, total }`, mais recente primeiro. |
| `/estabelecimentos` | `{ data, pagination }`; filtros `page`, `pageSize`, `cnes`, `municipio`, `uf`, `tipoUnidade`. |
| `/registros-mes` | `{ data, pagination }`; filtros `page`, `pageSize`, `id_data` ou `ano`+`mes`, `cnes`, `municipio`, `uf`. |
| `/dashboard` | `{ competencia, indicadores }`; `id_data` opcional. |
| `/dashboard/comparacao` | `{ data: [{ competencia, indicadores }, ...] }`; query `competencias=id1,id2,...`. |
| `POST /estabelecimentos` | Cria chamando `cnes_app.api_criar_estabelecimento($1::jsonb)`. |
| `PUT /estabelecimentos/:cnes` | Atualiza com estado esperado e novos valores, chamando a função SQL correspondente. |
| `DELETE /estabelecimentos/:cnes` | Exclui somente registro gerenciado, com estado esperado e confirmação no frontend. |
| `POST /registros-mes` | Cria chamando `cnes_app.api_criar_registro_mes($1::jsonb)`. |
| `PUT /registros-mes/:cnes/:id_data` | Atualiza a chave composta, comparando estado esperado. |
| `DELETE /registros-mes/:cnes/:id_data` | Exclui a chave composta somente se gerenciada e estado esperado corresponder. |

`cnes` e códigos municipais devem ser enviados como texto e aceitam apenas dígitos; UF aceita duas letras. Tamanho de página acima de 100, pares de competência incompletos, IDs inválidos, IDs repetidos e parâmetros não reconhecidos são rejeitados. A implementação atual não contém handlers POST, PUT, PATCH ou DELETE.

## Segurança e limites operacionais

- O modo production CRUD exige flag explícita e configurações Auth0 completas, allowlist por `sub`, hostname contendo o endpoint ID autorizado, usuário `cnes_backend`, banco esperado `bd-cnes-datasus` e `NEON_BRANCH=dev-aplicacao`. O endpoint ID precisa ser confirmado no painel Neon como associado à branch; o nome configurado isoladamente não comprova a branch.
- `DATABASE_URL` é lida somente de `backend/.env`; o código não contém connection string. `.env` e `.env.*` são ignorados pelo `.gitignore`, exceto os arquivos `.env.example`.
- Os exemplos usam credenciais fictícias. O `backend/.env` da máquina deve receber a URL correta localmente, sem copiá-la para frontend, Git, mensagens ou logs.
- O modo local exige loopback e a identidade de banco validada; em Render a flag local é false. Para produção, o preflight de startup verifica `current_user`, `current_database()`, EXECUTE nas seis funções, SELECT nos dados públicos e marcadores e ausência de DML direto inclusive nas tabelas auxiliares e snapshots.
- Auth0 verifica o token, e a allowlist de `sub` autoriza cada mutação. Sem cookie de sessão, as mutações usam bearer token explícito; CORS limita origens mas não substitui a autorização.
- As mutações chamam exclusivamente as seis funções SQL; erros PostgreSQL são mapeados sem expor mensagens internas. O banco e as funções precisam ser auditados numa cópia isolada da branch antes de qualquer ativação.
- O backend responde com mensagens genéricas em falhas de consulta e não registra detalhes do driver que poderiam conter dados de conexão.

## Execução e validação

Para iniciar, consulte os comandos no README raiz. O backend possui testes unitários/mockados de contratos, autorização, política de configuração e rotas; não acessam o banco. Builds e testes de integração CRUD ainda devem ser executados antes de ativar a escrita. Consulte `docs/seguranca-e-deploy.md` para a sequência de validação isolada.
