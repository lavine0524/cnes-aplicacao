# Segurança e preparação do CRUD publicado

Este documento descreve a configuração necessária para uma futura ativação. O código mantém `ENABLE_PRODUCTION_CNES_CRUD=false` no Render; nenhum deploy, login real ou operação no banco foi executado nesta etapa.

## Fluxo de autenticação

1. O React usa Auth0 como SPA com Authorization Code + PKCE. Access e refresh tokens ficam somente na memória do navegador (`cacheLocation="memory"`); não há client secret no Vercel nem token persistido em `localStorage`.
2. O frontend envia access token no cabeçalho `Authorization: Bearer` somente nas chamadas POST, PUT e DELETE.
3. O Express valida assinatura RS256, issuer e audience. Em seguida, compara o `sub` validado com `AUTH0_ALLOWED_SUBJECTS`, uma allowlist separada por vírgula. O backend responde 401 sem autenticação e 403 para identidade fora da allowlist.
4. Só depois dessas verificações, a rota valida o payload e chama uma função `cnes_app.api_*` por `SELECT` parametrizado. O backend não possui DML direto nas tabelas CNES.

O backend não cria sessão nem cookie de autenticação. Como o navegador não envia o bearer token automaticamente, a proteção não depende de cookies e não usa CSRF token. CORS permite somente origens exatas e não substitui autorização. Cabeçalhos de segurança, limite do JSON e limite de mutações por usuário também estão configurados.

O limite de mutações usa memória do processo do Render. Se o serviço tiver mais de uma instância ou exigir limite consistente entre reinícios, configure um rate limiter distribuído no gateway/serviço antes de depender desse limite como controle operacional.

## Modos de escrita

### Local

O modo local segue independente: `ENABLE_LOCAL_CNES_CRUD=true` exige `NODE_ENV=development`, `HOST=127.0.0.1`, `NEON_BRANCH=validacao-crud-v2`, endpoint de validação no hostname real, URL para `bd-cnes-datasus`, `current_user=cnes_backend` e `current_database()=bd-cnes-datasus`. Não usa Auth0, pois deve permanecer preso ao loopback local. Nunca use essa flag em Render.

### Render Preview de validação

O Preview é um modo separado do CRUD local e do CRUD de produção real. Ele só é aceito em `NODE_ENV=production` quando o Render informa simultaneamente `RENDER=true`, `RENDER_SERVICE_NAME=cnes-aplicacao-api-preview`, `RENDER_GIT_BRANCH=publicacao-auth0-crud` e `RENDER_GIT_REPO_SLUG=lavine0524/cnes-aplicacao`. Também exige `HOST=0.0.0.0`, `NEON_BRANCH=validacao-crud-v2`, `ENABLE_RENDER_PREVIEW_CNES_CRUD=true` e `ENABLE_PRODUCTION_CNES_CRUD=false` explícito. `ENABLE_LOCAL_CNES_CRUD` permanece false.

Configure exclusivamente no serviço Render Preview: `ENABLE_RENDER_PREVIEW_CNES_CRUD=true`, `NEON_PREVIEW_ENDPOINT_ID` com o ID confirmado no Neon, `NEON_BRANCH=validacao-crud-v2`, `DATABASE_URL` da branch de validação usando `cnes_backend`, `HOST=0.0.0.0`, `NODE_ENV=production`, `ENABLE_PRODUCTION_CNES_CRUD=false`, `ENABLE_LOCAL_CNES_CRUD=false`, `AUTH0_ISSUER_BASE_URL`, `AUTH0_AUDIENCE`, `AUTH0_ALLOWED_SUBJECTS` e `CORS_ALLOWED_ORIGINS` com a origem exata do frontend autorizado para o Preview. As variáveis automáticas `RENDER`, `RENDER_SERVICE_NAME`, `RENDER_GIT_BRANCH` e `RENDER_GIT_REPO_SLUG` não devem ser copiadas manualmente.

O serviço Preview precisa apontar para este repositório e branch e compilar o backend da pasta `backend` antes de iniciar: root directory `backend`, build command `npm ci && npm test` e start command `npm start`. O Blueprint `render.yaml` desta aplicação descreve o serviço `cnes-backend`, não configura automaticamente o serviço separado `cnes-aplicacao-api-preview`. Se o processo iniciar com uma mensagem antiga sobre `dev-aplicacao`, confira o commit implantado e os comandos/diretório de build do serviço Preview: `npm start` executa `dist/server.js`, que deve ser gerado a partir do `src` do mesmo commit.

A configuração recusa outros nomes de serviço, repositório ou branch de código; exige que o endpoint ID configurado corresponda ao hostname Neon da URL, banco `bd-cnes-datasus`, usuário `cnes_backend` e `sslmode` seguro. O pool também exige TLS com validação de certificado. Antes de configurar o serviço, confirme no painel Neon que o endpoint ID é realmente da branch `validacao-crud-v2`; a aplicação valida o hostname e a configuração do serviço, mas PostgreSQL não revela o nome da branch. O preflight read-only de identidade e privilégios executa antes de habilitar as rotas. Se ele falhar, o serviço inicia somente leitura. No Preview, mutações passam pela mesma validação JWT/Auth0 e allowlist de `sub` que o serviço publicado.

### Site publicado

O Render mantém escrita desligada até `ENABLE_PRODUCTION_CNES_CRUD=true`. O código só reconhece o modo se todas as configurações estiverem completas e válidas:

- `NODE_ENV=production` e `NEON_BRANCH=dev-aplicacao`;
- `DATABASE_URL` apontando para banco `bd-cnes-datasus`, com usuário `cnes_backend`;
- `NEON_APPLICATION_ENDPOINT_ID` igual ao endpoint ID real cujo hostname aparece na URL;
- endpoint confirmado manualmente no painel Neon como pertencente à branch `dev-aplicacao`;
- `AUTH0_ISSUER_BASE_URL` HTTPS, `AUTH0_AUDIENCE` e pelo menos um `sub` em `AUTH0_ALLOWED_SUBJECTS`.

Antes de abrir o listener, uma consulta somente de leitura verifica `current_user`, `current_database()`, `EXECUTE` nas seis funções, proprietário e `SECURITY DEFINER`, `search_path`, `SELECT` nas cinco tabelas públicas e nas duas tabelas de marcadores, ausência de DML direto nas tabelas públicas e auxiliares, ausência de acesso aos snapshots e que nenhuma função auxiliar é executável pelo runtime. Se a configuração externa estiver incompleta, as mutações permanecem em 404. Se o preflight do banco falhar, o backend continua servindo GET e mantém as mutações em 404.

A comparação entre o endpoint ID configurado separadamente e o hostname da connection string verifica o destino independentemente do rótulo NEON_BRANCH; ela não prova, sozinha, a branch Neon. O PostgreSQL não retorna o nome da branch em current_user ou current_database(). A correspondência endpoint → branch precisa ser confirmada no painel/API Neon e registrada na configuração. O valor de NEON_BRANCH sozinho não prova o destino.

## Auth0

Dados Auth0 fornecidos para esta aplicação: domain `dev-16u5u5im1n54tyxg.us.auth0.com`, client ID `7eAVorKAjCYBwPEu6xrTBoc0YiTOAEVI`, issuer `https://dev-16u5u5im1n54tyxg.us.auth0.com/` e audience `https://cnes-api`. A API usa RS256. O domain e o client ID são identificadores públicos; não há client secret no frontend.

As URLs informadas como configuradas na aplicação Auth0 são `https://cnes-aplicacao-r7xq.vercel.app` para callback, logout e web origin. Não foi possível consultar o painel Auth0 nesta sessão.

Como o frontend local usa `redirect_uri=window.location.origin`, um login local exige também adicionar `http://127.0.0.1:5173` aos Allowed Callback URLs, Allowed Logout URLs e Allowed Web Origins. O `.env` local já contém os identificadores públicos Auth0, mas o CRUD local permanece protegido pelo loopback e não depende de login. Não use a origem local como autorização para o site publicado.

1. Use a SPA e a API Auth0 já criadas para o projeto; confirme no painel que os identificadores coincidem com os valores acima, sem criar aplicações duplicadas.
2. Configure a aplicação SPA para Authorization Code + PKCE, usando RS256 na API; se utilizar `offline_access`, habilite Refresh Token Rotation e revogação/expiração apropriadas no Auth0.
3. Cadastre nos Allowed Callback URLs, Allowed Logout URLs e Allowed Web Origins as origens exatas de produção e de desenvolvimento autorizadas. Não permita domínios preview amplos para escrita.
4. Ative política de senha e proteção contra ataques de login/MFA apropriadas à conta Auth0.
5. Copie do painel os identificadores públicos (domain, client ID e audience) para variáveis Vercel `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID` e `VITE_AUTH0_AUDIENCE`.
6. No Auth0 Dashboard, abra **User Management → Users**, selecione cada conta autorizada e copie o campo **User ID** (claim `sub`). Cadastre somente esses IDs, separados por vírgula, em Render → serviço `cnes-backend` → Environment → `AUTH0_ALLOWED_SUBJECTS`. Não use e-mail nem invente IDs.

O client ID e audience da SPA são identificadores públicos, não senhas. Nunca configure client secret na Vercel, no bundle, no Git ou no `.env` do frontend.

## Render

Mantenha inicialmente estas variáveis:

```text
NODE_ENV=production
HOST=0.0.0.0
NEON_BRANCH=dev-aplicacao
ENABLE_LOCAL_CNES_CRUD=false
ENABLE_PRODUCTION_CNES_CRUD=false
```

Configure em campos privados do serviço, sem copiá-los para este repositório: `DATABASE_URL`, `NEON_APPLICATION_ENDPOINT_ID`, `AUTH0_ISSUER_BASE_URL`, `AUTH0_AUDIENCE`, `AUTH0_ALLOWED_SUBJECTS` e `CORS_ALLOWED_ORIGINS`. `DATABASE_URL` deve usar o papel de aplicação `cnes_backend`, nunca papel owner/admin. Defina `CORS_ALLOWED_ORIGINS=https://cnes-aplicacao-r7xq.vercel.app`, sem wildcard.

O projeto `render.yaml` declara o CRUD de produção desligado. Não habilite a flag até cumprir todos os testes deste documento e aprovar a branch/banco de destino. Alterar o Blueprint não muda uma variável já existente no painel automaticamente em todos os fluxos de deploy; confira o valor efetivo no Render.

## Vercel

- Root `frontend`, build `npm ci && npm run build`, output `dist`.
- Configure `VITE_API_URL=https://cnes-aplicacao-api.onrender.com` (sem `/api` e sem barra final).
- Configure `VITE_AUTH0_DOMAIN=dev-16u5u5im1n54tyxg.us.auth0.com`, `VITE_AUTH0_CLIENT_ID=7eAVorKAjCYBwPEu6xrTBoc0YiTOAEVI` e `VITE_AUTH0_AUDIENCE=https://cnes-api` nos ambientes apropriados. Não inclua segredos do backend.
- Restrinja callback, logout, CORS e previews às origens que realmente serão usadas.
- `frontend/vercel.json` mantém o rewrite SPA para rotas diretas.

## Banco e privilégios esperados

O backend de produção deve conectar exclusivamente com cnes_backend. Espera-se que esse papel tenha leitura das cinco tabelas públicas, SELECT somente das tabelas de marcadores necessárias à interface e EXECUTE somente nas seis funções CRUD aprovadas. Ele não deve ter DML direto nas tabelas públicas, auxiliares ou snapshots, nem SELECT nos snapshots. cnes_runtime deve ser NOLOGIN e herdado diretamente por cnes_backend com INHERIT TRUE, SET FALSE e sem ADMIN OPTION; o executor também deve ser NOLOGIN.

As funções `SECURITY DEFINER`, seus proprietários, triggers, marcadores e proteção do snapshot devem ser auditados na branch de destino antes da ativação. Os scripts existentes em `sql/01`–`sql/04` foram preparados para a branch de validação; não se presume que tenham sido instalados em `dev-aplicacao`. Não foi criado GRANT ou migração nova: qualquer diferença encontrada exige uma consulta administrativa read-only e um script específico revisado/testado em uma cópia isolada antes de aplicar.

## Sequência de validação antes do deploy

1. Executar build e testes mockados de backend e build do frontend.
2. Criar ou usar uma cópia isolada de `dev-aplicacao`; não testar escrita na branch Neon `production` nem diretamente na base original.
3. Confirmar endpoint, branch e papel do connection string no painel Neon; em seguida testar a inicialização do backend e confirmar a consulta de preflight.
4. Usar consultas administrativas somente de leitura para verificar roles, grants efetivos, propriedade/`SECURITY DEFINER` das seis funções, triggers, snapshots e marcadores. Confirmar ausência de DML direto para `cnes_backend`.
5. Com dados sintéticos e nessa cópia isolada, testar seis funções, validações, concorrência/estado esperado e limpeza somente pelas funções CRUD; nunca selecionar registro original para atualização ou exclusão.
6. Testar sem token (401), token inválido (401), usuário fora da allowlist (403), usuário autorizado, CORS de origem não permitida e limite de mutações (429). Não considerar a visibilidade dos botões uma barreira de segurança.
7. Fazer revisão humana dos resultados e só então planejar separadamente a alteração do valor `ENABLE_PRODUCTION_CNES_CRUD` para `true`. O presente trabalho não autoriza nem executa esse passo.

### O que não foi validado

Não há CLI nem integração autenticada de Auth0, Vercel ou Render disponível neste ambiente; nenhum painel foi alterado ou consultado. Os IDs públicos e as URLs autorizadas do Auth0 foram fornecidos e registrados nos exemplos. Ainda falta obter os `sub` reais no Auth0 e cadastrá-los no Render, confirmar endpoint/roles/grants em `dev-aplicacao` e validar o preflight antes de habilitar escrita.
