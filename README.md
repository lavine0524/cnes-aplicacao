# Aplicação CNES — UFPB

Aplicação web acadêmica para consultar e analisar dados do Cadastro Nacional de Estabelecimentos de Saúde (CNES). O sistema apresenta indicadores por competência, permite consultar estabelecimentos e registros mensais, e comparar períodos. Nesta versão, a API oferece somente operações de leitura.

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

- **Dashboard:** seleciona a competência mais recente inicialmente; permite escolher outra e apresenta estabelecimentos, leitos, consultórios e distribuições por UF e tipo de unidade.
- **Estabelecimentos:** consulta paginada com filtros por CNES, município, UF e tipo de unidade. A resposta usada pela interface não inclui CPF/CNPJ.
- **Registros Mensais:** consulta paginada com competência, CNES, município e UF; cada linha corresponde a um estabelecimento em uma competência. Os meses não são somados na listagem.
- **Comparação:** compara de 2 a 249 competências, com gráficos, tabela e diferenças numéricas em relação à competência anterior na ordem selecionada. A diferença não é apresentada como conclusão de aumento ou redução de capacidade.

As quatro páginas possuem estados de carregamento, erro e/ou ausência de resultados. A tabela de registros mensais e as tabelas/gráficos de comparação permitem rolagem horizontal quando necessário.

**Não há CRUD, autenticação ou autorização implementados nesta versão.** As rotas disponíveis são GET e as consultas existentes no backend são de leitura. CORS permite que navegadores leiam as respostas somente das origens configuradas, mas não autentica usuários nem bloqueia clientes HTTP diretos. Um backend publicado fica acessível pela sua URL; antes de compartilhar somente com pessoas específicas, configure proteção de acesso na plataforma ou adicione autenticação em uma etapa própria.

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

Preencha **localmente** `backend/.env` com `DATABASE_URL` da branch Neon `dev-aplicacao`. Mantenha `NEON_BRANCH=dev-aplicacao`. Não compartilhe nem versiona esse arquivo. O backend recusa iniciar se `NEON_BRANCH` não for exatamente `dev-aplicacao` ou se `DATABASE_URL` estiver vazia. A conexão usa SSL com validação do certificado.

Em outro terminal:

```powershell
cd frontend
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

O `.env` do frontend contém apenas `VITE_API_URL=http://127.0.0.1:3000`. Esse endereço aponta para o backend local, não contém credenciais de banco.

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

O arquivo `render.yaml` define um Web Service com raiz `backend`, build `npm ci && npm run build`, start `npm start` e health check em `/api/health`. O serviço define `HOST=0.0.0.0`, `NODE_ENV=production` e `NEON_BRANCH=dev-aplicacao`. O Render fornece `PORT` automaticamente; o backend usa `process.env.PORT` e, quando configurado, `process.env.HOST`.

No painel do Render, configure `DATABASE_URL` com a connection string da branch `dev-aplicacao`. O campo está marcado `sync: false` no Blueprint e não recebe valor no repositório. Configure também `CORS_ALLOWED_ORIGINS` com a origem exata da aplicação Vercel, por exemplo `https://nome-do-projeto.vercel.app` (sem barra final). Para mais de uma origem, separe origens completas por vírgula; não use `*`. Nunca inclua a connection string em `render.yaml`, `.env.example`, no frontend ou em logs.

### Frontend na Vercel

Configure o projeto Vercel com Root Directory `frontend`, preset Vite, Install Command `npm ci`, Build Command `npm run build` e Output Directory `dist`. Defina a variável de ambiente `VITE_API_URL` para a origem do serviço Render, sem `/api` e sem barra final, por exemplo `https://nome-do-servico.onrender.com`. O cliente frontend acrescenta `/api` às chamadas. A configuração `frontend/vercel.json` reescreve rotas do React Router para `index.html`, permitindo abrir diretamente `/estabelecimentos`, `/registros-mensais` e `/comparacao`.

### Ordem de configuração

1. Crie o Web Service do Render a partir do Blueprint e informe `DATABASE_URL` da branch `dev-aplicacao` no painel.
2. Obtenha a URL pública do serviço Render e configure-a como `VITE_API_URL` no projeto Vercel.
3. Faça o primeiro deploy do frontend para obter sua origem canônica `https://...vercel.app`.
4. Cadastre essa origem em `CORS_ALLOWED_ORIGINS` no Render e reinicie/reimplante o backend para carregar o valor.
5. Valide `/api/health`, `/api/db-health` e as páginas. `/api/db-health` executa somente `SELECT 1`.

Vercel e Render entregam URLs públicas por padrão. Como não existe login, qualquer pessoa que conheça a URL do frontend ou da API poderá fazer consultas de leitura; CORS não é controle de acesso. Se o link deve funcionar apenas para Bianca, Letícia e Kaio, habilite uma proteção de acesso na plataforma antes de compartilhar. Isso não é configurado nesta etapa.

## Endpoints GET

Todos os endpoints usam o prefixo `/api`.

| Endpoint | Uso e parâmetros |
|---|---|
| `/health` | Verifica o processo HTTP; retorna `{ "status": "ok" }`. |
| `/db-health` | Verifica a conexão com `SELECT 1`; se indisponível, retorna HTTP 503 sem detalhes de credenciais. |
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
- Os endpoints implementados são somente GET e executam consultas `SELECT`; não há operações de escrita.
- As métricas pertencem à competência retornada. Uma comparação não soma valores de competências distintas.
- Como não existe login, mantenha a aplicação restrita ao uso local. Antes de qualquer publicação futura, será necessário planejar controles de acesso para operações de escrita.

## Verificação

O build de TypeScript é executado por `npm.cmd run build` em cada pasta. Não há script automatizado de testes configurado nos `package.json`; a validação feita nesta etapa incluiu builds e chamadas GET aos endpoints e ao proxy local do Vite.
