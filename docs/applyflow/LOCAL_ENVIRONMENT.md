# ApplyFlow — ambiente local isolado

Revisão em **2026-12-02** na branch `fix/applyflow-local-environment-isolation`, baseada em `main` `cceb4d4542fe3d822ca197153ba7de7c649463df`.

Este documento descreve como desenvolver e testar sem abrir o banco de produção e sem chamar providers pagos. Não autoriza deploy, convite de coorte nem publicação da extensão.

## Configuração ativa

`apps/applyflow/.env.local` é gitignored. A cópia de trabalho aponta só para:

- host `127.0.0.1`, porta `5434`, banco `applyflow`
- `APPLYFLOW_DB_TARGET=local`
- `APPLYFLOW_PERSISTENCE_V2=true` para o `next dev` local poder exercitar a persistência V2
- `APPLYFLOW_THEIRSTACK_ENABLED=false`
- sem chave TheirStack, OpenAI, Nango, Stripe ou Supabase

O fingerprint SHA-256 do host, truncado em 16 hex, é `12ca17b49af22894`. O fingerprint do pooler de produção registrado no código é `3c193d95207920e0`. Não são o mesmo host.

A suíte unitária oficial continua desligando `APPLYFLOW_PERSISTENCE_V2` salvo `APPLYFLOW_F3_5_E2E=1`. Isso evita exigir Postgres em teste puro. O URL efetivo, quando existe, tem de ser local. A persistência V2 é coberta pelo opt-in F3.5, pelos testes `vitest.local-db.config.ts` e pelo Playwright `test:e2e:v2`.

## Preservação do ambiente anterior

Antes da troca, os arquivos abaixo foram copiados para fora do repositório:

`%LOCALAPPDATA%\ApplyFlow\env-backups\2026-12-02\`

- `.env.local` — 2353 bytes, tamanho idêntico ao original
- `.env.vercel.production.local` — 2459 bytes

O arquivo `.env.vercel.production.local` foi retirado de `apps/applyflow/` depois da cópia. Next.js não carregava esse nome, mas ele ficava no diretório do app. Para devolvê-lo ao lugar anterior, copie o backup de volta. Não commite nenhum dos dois.

Restaurar o `.env.local` anterior recoloca um alvo remoto no arquivo que o Vitest carrega. O guard novo deve recusar a suíte antes de conectar. Não use essa restauração para testes.

## Banco local

Contrato já existente em `apps/applyflow/docker-compose.yml`:

```bash
pnpm --filter applyflow db:up
pnpm --filter applyflow db:migrate
```

`db:migrate` usa `--force-local` e só aceita `127.0.0.1` ou `localhost`. Em 2026-12-02 o container `applyflow-postgres-local` (Postgres 16) subiu em `127.0.0.1:5434`. `prisma migrate deploy` reportou o datasource nesse host e não havia migrations pendentes.

O container descartável da suíte de scopes usou a porta `5439` e foi removido ao fim. O container de `5434` permanece no ar.

Se o Docker não estiver rodando, suba o Docker Desktop e repita `db:up`. Não aponte `DATABASE_URL` para outro host para “destravar” o teste.

## O que cada runner resolve

| Runner | Origem do URL | Bloqueio |
| --- | --- | --- |
| Next.js dev/build | `.env.local`, sem sobrescrever variável já presente no processo | Runtime fora da Vercel só abre Prisma para alvo `safe_local` ou URL ausente |
| Vitest oficial | carrega `.env.local` e em seguida `assertApplyFlowTestProcessIsolated` | recusa produção, Supabase, remoto, pooler `3c193d95207920e0`, flag TheirStack ligada e chaves de provider |
| Playwright local e V2 | força `127.0.0.1:5434` no processo e no webServer | TheirStack desligado; V2 só no config `playwright.v2.config.cjs` |
| `db:migrate` | `--force-local` substitui o URL e recusa marcador remoto em `DATABASE_URL` e `DIRECT_URL` | não imprime a URL |
| `backup:drill` | ignora `.env.local` remoto e usa o URL local fixo | host fora de localhost falha antes do dump |
| CI `test-applyflow` | URL local do service Postgres no workflow | `assert-ci-db` e build isolado com host `*.invalid` |

`NODE_ENV` não é o controle. O gate usa o host classificado por `classifyApplyFlowDbTarget`.

## Guards

- `classifyApplyFlowDbTarget` trata `DIRECT_URL` sozinho como alvo real. Um URL direto de produção não passa por “database ausente”.
- `resolveApplyFlowRuntimeDbAccess` nega banco remoto quando o processo não está na Vercel. Preview continua negado. Vercel Production continua o único runtime remoto aceito por esse gate.
- `assertApplyFlowTestProcessIsolated` roda no setup do Vitest, antes dos testes, sem abrir conexão.
- `run-prisma.cjs` recusa migrate/reset/push/seed/execute quando o host não é local ou quando o URL contém marcador Supabase ou o project ref de produção.
- Playwright não herda mais um `DATABASE_URL` remoto do processo pai.

Testes desses caminhos usam URLs sintéticas. Nenhum deles conecta no pooler de produção.

## Recuperação

1. Confirme o backup em `%LOCALAPPDATA%\ApplyFlow\env-backups\2026-12-02\`.
2. Para voltar ao desenvolvimento isolado, mantenha o `.env.local` local deste checkout.
3. `pnpm --filter applyflow db:up` e `pnpm --filter applyflow db:migrate`.
4. Se a suíte recusar o processo, leia só o `kind` e o `reason`. Não cole o URL no log.
5. O commit documental `ba27bbc3` continua em `docs/applyflow-baseline-consolidation`. Esta branch não o contém.

## Validação em 2026-12-02

Ambiente: Node `v22.21.1`, pnpm `10.29.3`, Prisma `6.19.2`, Docker Postgres 16 em `127.0.0.1:5434`. Nenhuma instalação de dependência nova.

| Comando | Exit | Resultado |
| --- | --- | --- |
| `@devflow/applyflow-core` test | 0 | 52 arquivos, 677 testes, 4,7s |
| core `tsc --noEmit` e `build` | 0 | `dist/` gitignored |
| app `tsc --noEmit` | 0 | depois do ajuste de tipo do guard |
| app eslint `src/**/*.{ts,tsx}` | 0 | avisos só em arquivos já ignorados pelo ESLint, quando incluídos de propósito |
| `pnpm --filter applyflow test` | 1 | 227 arquivos passaram, 1 falhou; 1625 testes passaram, 1 falhou, 14 skipped; 29,5s |
| Postgres `application-source-job-uniqueness.postgres.test.ts` | 0 | 8 testes no Docker local |
| F3.5 `APPLYFLOW_F3_5_E2E=1` | 0 | 17 testes |
| `vitest.local-db.config.ts` | 0 | 7 testes |
| scopes-default em `127.0.0.1:5439` | 0 | 3 testes |
| `applyflow-extension` test | 0 | 149 testes |
| `applyflow-extension` build | 0 | pacote local 0.2.1, sem publicação |
| `pnpm --filter applyflow build` | 0 | Next.js 16.1.6, `.env.local`, 55s |
| `test:e2e` | 0 | 5 testes, 40,6s, na segunda execução |
| `test:e2e:v2` | 0 | 10 testes, 1,2 min |
| `ci:release-gates:self-test` | 0 | F1–F4 |

A primeira `test:e2e` falhou porque `THEIRSTACK_API_KEY` vazio faz o gate responder `provider_not_configured` (503). O sentinel já usado pelo repositório, `should-not-be-used`, com a flag desligada, responde 403 `provider_not_available` e não chama a API. A segunda execução passou.

A falha da suíte oficial é `job-inbox-panel.test.tsx`: a análise ao vivo esperava score 100 e recebeu 85. O teste não abre banco nem provider. O código de match não foi alterado nesta branch.

`assert-no-secret-env-files` não foi usado como critério local: ele recusa qualquer `.env*` além de `.env.example`, e o `.env.local` gitignored precisa existir nesta máquina.

## Limitações

- Login Supabase real não está configurado neste `.env.local`. O E2E usa sessão sintética.
- O backup de 2026-10-02 citado no runbook de beta não foi reexecutado.
- A suíte oficial não ficou verde por causa da asserção de score.
- Isto não mede usuários, custo real ou o deploy em `origin/production`.
