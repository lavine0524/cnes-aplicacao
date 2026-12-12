# Aplicação CNES — UFPB

Aplicação web acadêmica para consultar e analisar dados do Cadastro Nacional de Estabelecimentos de Saúde (CNES), com dashboard de leitura e CRUD controlado para registros criados pela aplicação.

## Tecnologias

- Frontend: React, Vite, TypeScript, React Router, Recharts e CSS.
- Backend: Node.js, Express e TypeScript.
- Banco: PostgreSQL no Neon, acessado pelo backend com `pg`.
- Configuração local: `dotenv` no backend e variáveis `VITE_` no frontend.

## Arquitetura e pastas

```text
backend/
  src/
    config/database.ts        # pool pg, carregamento do .env e validação da branch
    modules/                   # rotas e serviços por domínio
    app.ts                     # middlewares e montagem das rotas
    server.ts                  # servidor HTTP local
  .env.example
frontend/
  src/
    app/                       # rotas React
    components/                # layout, navegação, cartões e gráficos
    pages/                     # Dashboard, Estabelecimentos, Registros Mensais e Comparação
    services/api.ts            # cliente HTTP da API
    types/                     # contratos TypeScript
    styles/global.css          # estilos e breakpoints responsivos
  .env.example
docs/
  arquitetura.md               # fluxo, consultas e indicadores
```

O navegador chama a API por meio do cliente `apiGet`. No modo de desenvolvimento, o Vite encaminha `/api` para `VITE_API_URL` (por padrão `http://127.0.0.1:3000`). Localmente, o backend escuta em `127.0.0.1`; em hospedagem, `HOST` configura o endereço de escuta. O backend obtém credenciais pelo arquivo local `backend/.env`, cria o pool de PostgreSQL e consulta as tabelas CNES.

## Funcionalidades existentes

- **CRUD controlado:** cria estabelecimento e registro mensal; edição e exclusão só aparecem para itens marcados pela aplicação e exigem estado esperado.

- **Dashboard:** seleciona a competência mais recente inicialmente; permite escolher outra e apresenta estabelecimentos, leitos, consultórios e distribuições por UF e tipo de unidade.
- **Estabelecimentos:** consulta paginada com filtros por CNES, município, UF e tipo de unidade. A resposta usada pela interface não inclui CPF/CNPJ.
- **Registros Mensais:** consulta paginada com competência, CNES, município e UF; cada linha corresponde a um estabelecimento em uma competência. Os meses não são somados na listagem.
- **Comparação:** compara de 2 a 249 competências, com gráficos, tabela e diferenças numéricas em relação à competência anterior na ordem selecionada. A diferença não é apresentada como conclusão de aumento ou redução de capacidade.

As quatro páginas possuem estados de carregamento, erro e/ou ausência de resultados. A tabela de registros mensais e as tabelas/gráficos de comparação permitem rolagem horizontal quando necessário.

O CRUD de estabelecimento e registro mensal chama somente as funções PostgreSQL `cnes_app.api_*`, sem DML direto nas tabelas. O modo de produção exige Auth0, allowlist de usuários e pré-validação da conexão; por padrão permanece desligado. Consulte [docs/seguranca-e-deploy.md](docs/seguranca-e-deploy.md) antes de qualquer ativação.

## Banco de dados

O backend consulta as tabelas `data_competencia`, `estabelecimento`, `localizacao`, `registro_mes` e `tipo_unidade` no schema `public`. Os relacionamentos são:

- `estabelecimento.id_municipio` → `localizacao.id_municipio`;
- `estabelecimento.id_tipo_unidade` → `tipo_unidade.id_tipo_unidade`;
- `registro_mes.id_data` → `data_competencia.id_data`;
- `registro_mes.id_estabelecimento_cnes` → `estabelecimento.id_estabelecimento_cnes`.

`registro_mes` é identificado pela chave composta (`id_data`, `id_estabelecimento_cnes`). Detalhes das colunas consultadas e das métricas estão em [docs/arquitetura.md](docs/arquitetura.md).

## Preparação do ambiente

Instale Node.js e npm. Abra dois terminais na pasta do projeto e instale as dependências usando os arquivos de lock:

```powershell
cd backend
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Preencha **localmente** `backend/.env` com `DATABASE_URL` da branch Neon `dev-aplicacao` e mantenha `NEON_BRANCH=dev-aplicacao` para o fluxo de leitura. Não compartilhe nem versione esse arquivo. O backend usa SSL com validação do certificado. Para CRUD local, configure separadamente `ENABLE_LOCAL_CNES_CRUD=true`, `NODE_ENV=development`, `NEON_BRANCH=validacao-crud-v2`, `HOST=127.0.0.1`, `NEON_VALIDATION_ENDPOINT_ID` confirmado e URL do usuário `cnes_backend`; esse modo não deve ser exposto publicamente.

Em outro terminal:

```powershell
cd frontend
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

O `.env` do frontend usa `VITE_API_URL=http://127.0.0.1:3000`. Auth0 é opcional localmente e só é necessário para a interface de produção; os valores VITE são identificadores públicos e não podem conter client secret ou credenciais do banco.

## Iniciar localmente

Terminal 1 — backend, executado a partir da pasta `backend` para carregar `backend/.env`:

```powershell
npm.cmd run build
npm.cmd start
```

Terminal 2 — frontend, executado a partir de `frontend`:

```powershell
npm.cmd run dev
```

Abra o endereço local mostrado pelo Vite (por padrão `http://127.0.0.1:5173`). Para encerrar cada servidor, use `Ctrl+C` no terminal correspondente.

O script `npm.cmd run dev` do backend usa `tsx watch`. Neste ambiente, esse fluxo já apresentou o erro `uv_os_get_passwd`; para a demonstração, use o fluxo validado de compilação e `npm.cmd start` acima.

## Publicação online (Vercel + Render)

Esta seção prepara a configuração; ela não executa deploy, não envia código e não altera o banco.

### Backend no Render

O arquivo `render.yaml` define um Web Service com raiz `backend`, build `npm ci && npm test` (build mais testes mockados), start `npm start` e health check em `/api/health`. O serviço define `HOST=0.0.0.0`, `NODE_ENV=production` e `NEON_BRANCH=dev-aplicacao`. O Render fornece `PORT` automaticamente; o backend usa `process.env.PORT` e, quando configurado, `process.env.HOST`.

No painel do Render, mantenha `ENABLE_LOCAL_CNES_CRUD=false` e `ENABLE_PRODUCTION_CNES_CRUD=false` até terminar a validação indicada em [docs/seguranca-e-deploy.md](docs/seguranca-e-deploy.md). Para leitura, configure `DATABASE_URL` da branch `dev-aplicacao`; antes de habilitar escrita, use o papel `cnes_backend` e confirme seus grants efetivos. Configure `NEON_APPLICATION_ENDPOINT_ID` e as variáveis privadas Auth0 antes de qualquer ativação. O campo `DATABASE_URL` está marcado `sync: false` no Blueprint e nunca recebe valor no repositório. `CORS_ALLOWED_ORIGINS` deve listar a origem Vercel exata, sem wildcard. Nunca inclua connection string em `render.yaml`, `.env.example`, frontend ou logs.

### Frontend na Vercel

Configure o projeto Vercel com Root Directory `frontend`, preset Vite, Install Command `npm ci`, Build Command `npm run build` e Output Directory `dist`. Defina `VITE_API_URL` para a origem do Render e, para login, `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID` e `VITE_AUTH0_AUDIENCE`. Não use client secret. Cadastre as URLs Vercel canônicas em Auth0 e CORS. A configuração `frontend/vercel.json` mantém o rewrite SPA.

### Ordem de configuração

1. Configure Auth0 (SPA + API) e registre as origens callback/logout autorizadas.
2. Confirme no Neon o endpoint da branch `dev-aplicacao` e valide os privilégios de `cnes_backend` com consultas somente de leitura.
3. Mantenha o CRUD de produção desligado durante o primeiro deploy e configure os valores privados no Render.
4. Configure Vercel com `VITE_API_URL` e os três identificadores públicos Auth0; configure CORS com a origem canônica do frontend.
5. Execute o procedimento de teste numa cópia isolada do banco. Só depois da revisão autorize separadamente `ENABLE_PRODUCTION_CNES_CRUD=true`.

Vercel e Render entregam URLs públicas por padrão. As consultas GET continuam públicas; operações de escrita exigem token válido e usuário autorizado no backend. CORS não é controle de acesso.

## CRUD e autenticação

As seis rotas de escrita chamam exclusivamente as funções `cnes_app.api_*` por consultas parametrizadas. O backend não executa DML direto nas tabelas públicas ou auxiliares. Atualização e exclusão exigem estado esperado; os botões de editar e excluir só aparecem para linhas marcadas como `gerenciado_pela_aplicacao === true`.

O modo local (`ENABLE_LOCAL_CNES_CRUD=true`) permanece separado do modo de produção e só aceita `NODE_ENV=development`, `HOST=127.0.0.1`, `NEON_BRANCH=validacao-crud-v2`, endpoint validado e usuário efetivo `cnes_backend`. O modo local não usa login e não deve ser exposto na internet.

O CRUD publicado fica desligado por padrão (`ENABLE_PRODUCTION_CNES_CRUD=false`). Para habilitá-lo futuramente, o backend exige Auth0 configurado, uma allowlist de `sub` autorizados, branch `dev-aplicacao`, endpoint Neon confirmado independentemente, URL com usuário `cnes_backend`, banco `bd-cnes-datasus` e verificações de identidade e privilégios no início do processo. Configuração incompleta mantém mutações em 404; se o preflight vivo do banco falhar, o serviço segue com GET e mantém a escrita desativada.

O frontend usa Auth0 SPA com Authorization Code + PKCE e cache somente em memória. Tokens são enviados no cabeçalho `Authorization: Bearer`; o backend valida assinatura RS256, issuer, audience e `sub`. Não há sessão/cookie de autenticação no backend, então o navegador não envia credencial automaticamente e o CSRF clássico por cookie não se aplica. CORS aceita apenas origens explícitas e nunca substitui a autorização do backend.

Consulte [docs/seguranca-e-deploy.md](docs/seguranca-e-deploy.md) para preparar Auth0, Render, Vercel, a conexão Neon e a validação antes de habilitar escrita. Nenhuma configuração externa é ativada por este código e nenhuma migração de banco é executada.

## Endpoints GET

Todos os endpoints usam o prefixo `/api`.

| Endpoint | Uso e parâmetros |
|---|---|
| `/health` | Verifica o processo HTTP; retorna `{ "status": "ok" }`. |
| `/db-health` | Diagnóstico temporário somente fora de produção e com flag explícita; retorna status e identidade de conexão sem credenciais. |
| `/auth/session` | Com Auth0 configurado, valida o bearer token e retorna apenas se a sessão está autorizada para as ações CRUD. |
| `/localizacoes` | Lista municípios; filtros opcionais `municipio` (código) e `uf`. |
| `/tipos-unidade` | Lista códigos e descrições dos tipos de unidade. |
| `/competencias` | Lista competências por ano/mês, da mais recente para a mais antiga. |
| `/estabelecimentos` | Lista com `page`, `pageSize` (máximo 100), `cnes` (prefixo), `municipio`, `uf` e `tipoUnidade`. |
| `/registros-mes` | Lista com `page`, `pageSize` (máximo 100), `id_data` ou `ano`+`mes`, `cnes`, `municipio` e `uf`. `id_data` não deve ser combinado com `ano`/`mes`. |
| `/dashboard` | Indicadores de uma competência; `id_data` opcional. Sem parâmetro, usa a competência mais recente. |
| `/dashboard/comparacao` | Compara competências separadamente; parâmetro obrigatório `competencias` com IDs separados por vírgulas, de 2 a 249 IDs únicos. |

Parâmetros de consulta inválidos retornam HTTP 400; uma competência inexistente no dashboard ou comparação retorna HTTP 404. Erros internos de consulta retornam respostas genéricas. CNES e códigos municipais são tratados como strings na interface.

## Cuidados com dados e Neon

- Use somente a branch Neon `dev-aplicacao`. A branch é conferida no backend antes da criação do pool.
- Nunca coloque `DATABASE_URL`, senhas ou outras credenciais no frontend, no Git, no README ou em logs.
- Os arquivos `.env` são ignorados pelo `.gitignore`; os `.env.example` usam placeholders fictícios.
- A aplicação não retorna o campo `cpf_cnpj` nas consultas de estabelecimento e registro mensal.
- As consultas GET usam `SELECT`; as seis operações CRUD chamam apenas funções `SECURITY DEFINER` do schema `cnes_app`.
- As métricas pertencem à competência retornada. Uma comparação não soma valores de competências distintas.
- O CRUD de produção permanece desativado até confirmar o endpoint `dev-aplicacao`, permissões efetivas, Auth0 e allowlist no Render.

## Verificação

Execute `npm.cmd run build` em `backend` e `frontend`. Os testes unitários do backend são executados com `npm.cmd test`; usam mocks e não acessam o banco. O procedimento para validação de integração antes do deploy está em `docs/seguranca-e-deploy.md`.
