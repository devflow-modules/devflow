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
- Cookies SSR do Next (`@supabase/ssr` + middleware) **não** foram exercitados com boot do app nesta sessão.
- **Auth hospedada** (redirects OAuth, cookies de domínio Production): **PENDING** — aprovação local ≠ configuração cloud.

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
| A. Publicar branch de release (já existe local) | OK |
| B. Abrir **PR draft** contra `production` | **GO** (não cria bloqueador artificial; schema+backup+auth local+restore sintético) |
| C. Merge em `production` | **NO-GO** até aceite explícito de restore-PII policy + auth hospedada/smoke |
| D. Publicação e smoke remoto | **NO-GO** |
| E. Expansão do beta / coorte | **NO-GO** |
| Extensão 0.2.1 | track separado (fora deste RC) |
| Rollback | procedimento de alias/hold anterior permanece documentado; não exercitado aqui |
| Smoke remoto | não executado (sem deploy) |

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

- **PR draft:** **GO**
- **Merge / publicação / smoke / beta:** **NO-GO**

RC funcional `909f3d2f` preservado; nenhum ambiente remoto alterado nesta execução.
