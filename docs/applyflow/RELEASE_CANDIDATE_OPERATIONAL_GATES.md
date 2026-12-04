# ApplyFlow — operational gates for release candidate

Revisão em **2026-12-04** (Supabase local + recuperação sintética).

Candidato funcional: `909f3d2f`. Tip documental desta nota: ver `git rev-parse HEAD`.
Base Production: `3d01ba24`. Branch: `release/applyflow-security-matching-baseline-production`.

## Ambiente desta execução

| Item | Valor |
| --- | --- |
| Supabase local | `%LOCALAPPDATA%\ApplyFlow\supabase-local-ops` (`project_id=applyflow-local-iso`) |
| CLI | `npx supabase@2.65.3` (`init` + `start`; sem `link` / sem remoto) |
| API / DB | `127.0.0.1:54321` / `127.0.0.1:54322` (Postgres **17.6**, `supabase_vault` presente) |
| Mail | Mailpit local `127.0.0.1:54324` (sem e-mail externo) |
| Postgres app legado | `applyflow-postgres-local` em **5434** preservado (PG 16) |
| Runtime `.env.local` | **não** alterado (continua `127.0.0.1:5434`) |
| Credenciais locais | `%LOCALAPPDATA%\ApplyFlow\ops-credentials\2026-12-04\supabase-local-iso.status.env` (fora do Git) |
| Evidência sintética | `%LOCALAPPDATA%\ApplyFlow\db-backups\2026-12-04-synth\` (fora do Git) |

## Causa comprovada da falha schema-only anterior

Tentativa: `pg_dump --schema-only` Production → `psql -v ON_ERROR_STOP=1` em DB descartável no Postgres **16.15** (`127.0.0.1:5434`).

| Ordem | Falha | Classificação |
| --- | --- | --- |
| 1 (abort imediato) | `unrecognized configuration parameter "transaction_timeout"` (linha ~11 do `.schema.sql`) | **Incompatibilidade de versão** (dump PG **17.6** → restore PG **16**) |
| 2 (se o alvo fosse PG17 vanilla) | extensão `supabase_vault` / schema `vault`, roles `supabase_*` / `anon` / `authenticated`, schemas `auth`/`storage`/`realtime` | **Incompatibilidade de ambiente** (plataforma Supabase ausente) |
| Não aplicável | corrupção do arquivo | `pg_restore -l` exit 0 (521 linhas); SHA-256 estável |

Conclusão: o backup **não** está corrompido; um Postgres convencional local **não** é alvo adequado para restore integral do dump Production.

Objetos de plataforma (`auth`, `storage`, `vault`, roles, extensões) devem ser **recriados pela infraestrutura Supabase**; o dump lógico recupera sobretudo o catálogo/`public` (incl. `applyflow_*` + `_prisma_migrations`) e metadados Postgres associados.

## Acesso operacional

| Fonte | Resultado |
| --- | --- |
| Vercel `env pull` production | Secrets → placeholders `[SENSITIVE]` |
| Backup operador `env-backups\2026-12-02` | Usado na execução anterior (schema live + dump Production) |
| Supabase CLI local | Stack isolada `applyflow-local-iso` **PASS** |
| `.env.local` do app | Permanece local `5434` |

## Schema live (Production)

Classificação: **COMPATIBLE** (execução anterior, READ ONLY).

- 8 migrations finished; 12 tabelas públicas; RLS on em `applyflow_*`.
- Projeto `qygwhuwvilkekfkgoizb`; hostFp `3c193d95207920e0`.

## Backup Production

| Campo | Valor |
| --- | --- |
| Timestamp (UTC) | 2026-12-04T18:31:46Z |
| SHA Production ativo | `3d01ba24` |
| Formato | PostgreSQL custom |
| Tamanho | 468229 bytes |
| SHA-256 | `f7d00256c12f12edf6b6314cbb4f6a8e85d748eaeb34578b1e3f9f084b869bf5` |
| `pg_restore -l` | 521 linhas, exit 0 |
| Localização | `%LOCALAPPDATA%\ApplyFlow\db-backups\2026-12-04\` |
| TOC (meta) | schemas plataforma + 11 `TABLE DATA applyflow_*` presentes |
| Limitações | Não substitui Auth hospedado / Storage / PITR managed |

## Auth real local

**PASS** (GoTrue local, não mock E2E).

Evidência (`applyflow-local-auth-restore-*.json`):

- 2 usuários sintéticos `@example.invalid`
- login / logout / getUser / refresh / bad-password denied / unauthenticated
- subjects distintos; contas `pilotEligible=true`, `canonicalPersistence=v2_cloud`
- isolamento: 1 job por conta; cross-account leak = 0

Limitações:

- Camada GoTrue/`@supabase/supabase-js` validada (mesmo contrato de `signInWithPassword` do login ApplyFlow).
- **Auth hospedada** (redirects OAuth, cookies de domínio Production): **PENDING** — aprovação local ≠ configuração cloud.

## Auth real via ApplyFlow + Persistência V2 via app

**PASS** — `next dev` (Next 16.1.6, webpack) em `127.0.0.1:3011` contra o Supabase local `applyflow-local-iso`; sessões obtidas **só** pela UI oficial (`/login` → "Create account" / "Sign in"; logout por `data-testid="applyflow-logout"`). Sem mocks, cookies fabricados ou `APPLYFLOW_E2E*`.

Configuração de teste (env do processo; `.env.local` **não** alterado; launcher fora do Git):

| Variável | Valor |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` / publishable key | stack local `127.0.0.1:54321` |
| `DATABASE_URL` / `DIRECT_URL` | DB local `127.0.0.1:54322` (guard `safe_local`) |
| `APPLYFLOW_DB_TARGET` | `local` |
| `APPLYFLOW_PERSISTENCE_V2` | `true` |
| `APPLYFLOW_PERSISTENCE_V2_ROLLOUT_ACCOUNTS` | IDs das 3 contas sintéticas |
| `NEXT_PUBLIC_APPLYFLOW_URL` | `http://127.0.0.1:3011` (allowlist same-origin) |
| Providers pagos / Sentry / Stripe / Nango / LLM / TheirStack | desligados ou vazios; `VERCEL*` removidas |

Elegibilidade: contas A e B → `pilotEligible=true` pelo CLI oficial `scripts/persistence-v2/pilot-cli.ts` (`status` → `grant --confirm`, alvo `safe_local`); C permanece não elegível. Nenhum registro criado por SQL.

Fase 1 (6/6 PASS): `/me` e `/jobs` sem sessão → 401; signup de A/B/C pela UI (`POST /auth/v1/signup` 200); primeiro `/me` → 200 `v1` / `rollout_excluded` / `v1_local` (upsert da conta pelo app).

Fase 2 (30/30 PASS, execução final):

| Gate | Rota | Método | Esperado | Observado |
| --- | --- | --- | --- | --- |
| Senha errada | `/login` | UI | alerta, sem sessão | alerta; 0 cookies `sb`; `/me` 401 |
| Cookie SSR | `/login` → `/account` | UI | cookie `sb-*-auth-token` | `sb-127-auth-token*`, `SameSite=Lax`, `path=/` |
| Sessão no servidor | `/api/applyflow/v2/me` | GET | 200, conta A | 200 `599c635b…` `v2_active` / `canonical_v2` |
| Recuperação de sessão | `/me` em nova aba | GET | 200 | 200 |
| Antes da ativação | `/api/applyflow/v2/jobs` | GET | 403 `persistence_v2_migration_required` | 403 (execução anterior, antes da ativação de A) |
| Ativação A / B | `/api/applyflow/v2/activate` | POST | 200 `v2_active` | 200 (ativação em execução anterior; final `already_active`) |
| Modo pós-ativação | `/me` | GET | `v2_active` / `v2_cloud` | `v2_active` / `v2_cloud` |
| Criar job | `/api/applyflow/v2/jobs` | POST | 201 | 201 `version=1` |
| Ler job | `/api/applyflow/v2/jobs/:id` | GET | 200 | 200 |
| Atualizar job | `/api/applyflow/v2/jobs/:id` | PATCH | 200, versão +1 | 200 `version=2` |
| Application ligada ao job | `/api/applyflow/v2/applications` | POST | 201 | 201 `status=reviewing` |
| Persistência após reload | `/jobs` + `/applications` | GET | dados atualizados | job atualizado + application com `sourceJobId` |
| Duas contas | `/me` A e B em paralelo | GET | contas distintas | `599c635b…` ≠ `8bce89c8…` |
| Isolamento listas | `/jobs`, `/applications` como B | GET | sem dados de A | 200, `hasA=false` |
| Leitura cruzada | `/jobs/:id`, `/applications/:id` de A como B | GET | 404 | 404 / 404 |
| Mutação cruzada | PATCH em job/application de A como B | PATCH | 403/404 | 404 / 404 |
| A inalterado | `/jobs` como A | GET | título de A preservado, job de B invisível | preservado; `seesB=false` |
| Logout | `/account` → "Sair" | UI | cookies limpos; 401 | 0 cookies `sb`; `/me` 401; `/jobs` 401 |
| Logout isolado | `/me` como B | GET | 200 | 200 |
| Conta não elegível C | `/me` | GET | `v1` / `not_eligible` | `v1` / `not_eligible` |
| C sem V2 | `/jobs`, `/activate` | GET/POST | 403 | 403 `persistence_v2_not_eligible` (ambos) |
| CSRF cross-origin | `/jobs` com `Origin` externo | POST | 403 `csrf_rejected` | 403; B continua autenticado |

Higiene: processo Next sem conexões TCP não-loopback durante o teste; log do servidor sem chaves, JWT, connection strings ou marcador Production; 0 erros. Next parado ao final; Supabase local mantido.

Falhas intermediárias (todas do driver de teste, nenhuma do produto): preenchimento antes da hidratação, `waitForURL` casando `?next=/account`, `Failed to fetch` por recompilação do dev server (servidor registrou 200), payload `jobMatch` inválido (400 `invalid_payload` correto), clique de logout antes da hidratação.

## Classificação das evidências

| Evidência | Estado |
| --- | --- |
| Auth via API Supabase (GoTrue local) | **PASS** |
| Auth via ApplyFlow (UI, cookies SSR, middleware, logout) | **PASS** (local) |
| V2 via app (`/api/applyflow/v2/*`) | **PASS** (local) |
| Isolamento por sessão real | **PASS** (local) |
| Restore sintético dos objetos ApplyFlow | **PASS com ressalvas** (warnings de plataforma) |
| Restore integral da plataforma Supabase | **não comprovado** |
| Restore Production com PII | **PENDING** |
| Auth hospedada (domínio Production, redirects) | **PENDING** |

## Backup e restore sintéticos

**PASS** (procedimento compatível; alvo = segundo DB descartável no Postgres Supabase local 17.6).

| Campo | Valor |
| --- | --- |
| Dump | custom, **sem** `--no-owner` / `--no-acl` (alvo tem roles Supabase) |
| Bytes / SHA-256 | 324353 / `df97b544778a848d5f2eb3a664ac84ac6f96b3fb5ed283f15e80628b504a58aa` |
| `pg_restore -l` | 688 linhas, exit 0 |
| Restore | exit 1 com warnings de `ALTER DEFAULT PRIVILEGES` (plataforma); **dados ApplyFlow OK** |
| Pós-restore | 11 tabelas `applyflow_*`, 8 migrations, 2 jobs + 2 accounts sintéticos, `supabase_vault` presente |
| Descarte | DB descartável dropado |

Justificativa das opções: espelhar o formato Production (`--format=custom`) e **não** usar `--no-owner/--no-acl` quando o destino é stack Supabase-equivalente; tolerar exit ≠ 0 só após verificação estrutural ApplyFlow.

## Restore Production (dados reais)

**PENDING** — não executado nesta sessão (PII).

Requisitos mínimos para autorização futura:

1. Ambiente descartável **Supabase-equivalente** (Postgres 17.x + roles/extensões plataforma) ou restore managed/PITR no console Supabase.
2. Controle de acesso restrito ao operador; volumes sem sync cloud não autorizado.
3. Rede isolada; serviços restaurados **não** publicados.
4. Criptografia do armazenamento do dump e do volume restore.
5. Política de retenção + procedimento de descarte por escrito.
6. Permissão explícita do operador para processar PII do dump.
7. Plano: restore → verificação estrutural (migrations/constraints/RLS counts) → **sem** uso de dados reais em dev cotidiano → descarte.

Plano técnico (só após aprovação): preferir restore managed Supabase; se lógico, restaurar em projeto/stack isolado PG17 Supabase — **não** em `5434` PG16.

## Release readiness (camadas)

| Camada | Estado |
| --- | --- |
| A. Publicar branch de release | OK (`origin/release/applyflow-security-matching-baseline-production`) |
| B. **PR draft** contra `production` | OK — [#311](https://github.com/devflow-modules/devflow/pull/311) (draft, sem auto-merge) |
| C. Merge em `production` | **NO-GO** até aceite explícito de restore-PII policy + auth hospedada/smoke |
| D. Publicação e smoke remoto | **NO-GO** |
| E. Expansão do beta / coorte | **NO-GO** |
| Extensão 0.2.1 | track separado (fora deste RC) |
| Rollback | procedimento de alias/hold anterior permanece documentado; não exercitado aqui |
| Smoke remoto | não executado (sem deploy Production) |

## Preflight do PR (2026-12-04)

| Item | Resultado |
| --- | --- |
| Diff `origin/production...HEAD` | 27 arquivos: `apps/applyflow`, `packages/applyflow-core`, `docs/applyflow`, `docs/operations`, scripts de ignore Vercel |
| Outros produtos / extensão | sem mudanças; extensão `0.2.0` |
| Env, dumps, credenciais | nenhum arquivo versionado |
| CI (`ci.yml`, `pull_request` → `production`) | `test-applyflow` com Postgres de serviço descartável; build com host `*.invalid` |
| Previews do PR | ApplyFlow e WhatsApp: GitHub deployments `Preview – …` (`production_environment=false`); Portal e Financeiro cancelados pelo Ignored Build Step |
| Preview ApplyFlow e banco | `runtime-db-guard` nega DB fora de `production` na Vercel |
| Production Branch Vercel | ApplyFlow `production`; WhatsApp / Financeiro / Portal `main` |
| Aliases Production | inalterados (WhatsApp, ApplyFlow, Financeiro, Portal = deployments do snapshot anterior) |

## Procedimento reproduzível (local)

```text
cd %LOCALAPPDATA%\ApplyFlow\supabase-local-ops
npx supabase@2.65.3 start
npx supabase@2.65.3 status -o env  > (UTF-8) ops-credentials\...\supabase-local-iso.status.env

# migrations ApplyFlow no DB local (DIRECT_URL/DATABASE_URL = DB_URL local; nunca Production)
cd <repo>\apps\applyflow
npx prisma migrate deploy

# validação (script operacional fora do Git)
node %LOCALAPPDATA%\ApplyFlow\supabase-local-ops\scripts\validate.mjs <status.env> <outDir> <repo>\apps\applyflow\prisma\migrations
```

Parar stack (quando apropriado): `npx supabase@2.65.3 stop` no workdir isolado. **Não** remove o Postgres `5434`.

## GO/NO-GO

- **PR draft:** **GO** (aberto: [#311](https://github.com/devflow-modules/devflow/pull/311))
- **Merge / publicação / smoke / beta:** **NO-GO** — pendentes: auth hospedada, política de restore com PII, smoke remoto

RC funcional `909f3d2f` preservado; mutações apenas no Supabase local (contas e registros sintéticos, grant de pilot local); nenhum ambiente Production alterado.


## Correção direcionada do retorno de foco

A classificação anterior como somente E2E instável foi revisada após reprodução local: com CPU Chromium 4x mais lenta, 2/3 execuções focaram a CTA stretch antes de aplicar o filtro salvo apply. Quando o filtro removeu a vaga, o foco passou ao body. Trata-se de corrida funcional pré-existente de hidratação; as falhas operacionais interrompidas anteriores continuam separadas.

A prontidão de navegação agora é estado React confirmado junto dos filtros, em vez de ref alterada antes do render. Persistência de filtros e restauração de foco aguardam esse commit. Isso impede que efeitos iniciais/StrictMode sobrescrevam o snapshot salvo ou consumam a âncora contra a lista anterior. Teste E2E reduz CPU e verifica que a CTA escondida nunca recebe foco; não aumenta timeout nem adiciona retries.

Validação local: baseline normal 6/6; diagnóstico anterior à correção 2 falhas/3; após correção 9/9 E2E (três cenários, três repetições, zero retries), 28/28 testes unitários de componente/navegação. CI remoto do novo head deve ser conferido separadamente. Nenhuma suite completa foi disparada manualmente. O uso inicial de pnpm tentou verificar dependências e abortou sem TTY; a execução final usou os binários instalados diretamente, sem reinstalação.

Esta correção funcional é posterior à referência 909f3d2f: não descrever o novo head como apenas documental. Autenticação hospedada e política de PII continuam pendentes; não há aprovação de merge/deployment.

## Proposta de política de recuperação — aguarda aceite

Escopo proposto: validar recuperabilidade em destino descartável Supabase-equivalente PG17, preferindo restore gerenciado quando disponível. Não restaurar no PostgreSQL legado 5434 nem publicar o destino. Operador responsável: proprietário do projeto, com acesso exclusivo, armazenamento/volume criptografados e sem sincronização externa. Credenciais fora de Git/logs.

Antes da execução, registrar autorização explícita para PII, destino, operador e prazo de retenção. Proposta de prazo: apagar somente a cópia temporária de ensaio e o volume até 24 horas após concluir/abortar o teste; conservar o backup original segundo sua política vigente, sem exclusão automática. O aceite desta proposta não autoriza por si só o acesso aos dados.

Critérios de sucesso: hash/TOC válidos; restaurar em transação/procedimento compatível; classificar todos os erros; verificar migrations, constraints, RLS, privilégios e contagens sem expor conteúdo pessoal. Não considerar exit 1 com erros ignorados como prova de restauração integral. Registrar tempo efetivo de recuperação e janela do backup; RTO/RPO ainda não medidos. Falha em qualquer critério mantém NO-GO e a origem intacta. Encerrar acessos e confirmar descarte autorizado da cópia/volume ao final.

Smoke hospedado proposto, também sem execução nesta etapa: duas contas sintéticas no domínio aprovado, login/sessão/refresh/logout, isolamento e V2, sem providers pagos; evidência sem tokens/PII. Exige autorização separada para o ambiente e não implica merge, publicação ou expansão do beta.
