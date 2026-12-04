# ApplyFlow — operational gates for release candidate

Revisão em **2026-12-04** (atualização pós-credencial operacional).

Candidato funcional: `909f3d2f`. Tip documental desta nota: ver `git rev-parse HEAD`.

## Acesso operacional

| Fonte | Resultado |
| --- | --- |
| Vercel `env pull` production | `DATABASE_URL`/`DIRECT_URL` como Secret → placeholders `[SENSITIVE]` (não utilizável) |
| Backup operador `%LOCALAPPDATA%\ApplyFlow\env-backups\2026-12-02\.env.local` | Contém URLs Postgres do pooler Production (host fingerprint `3c193d95207920e0`, projeto `qygwhuwvilkekfkgoizb`) |
| `.env.local` do app | Permanece **local** `127.0.0.1:5434` (não substituído) |
| GitHub Actions secrets | Sem secret ApplyFlow DB |
| Supabase CLI | Autenticado; projetos listados; **sem** instância ApplyFlow isolada de teste |

## Schema live

Classificação: **COMPATIBLE**.

- READ ONLY via `DIRECT_URL` operacional separado do runtime.
- `_prisma_migrations`: 8 aplicadas, finished=true, rolled_back=false; alinhadas ao RC.
- 12 tabelas públicas (11 `applyflow_*` + `_prisma_migrations`).
- RLS=true em todas as tabelas `applyflow_*`.
- Postgres 17.6; database `postgres`.
- Sem migrate/deploy/push.

## Backup Production

| Campo | Valor |
| --- | --- |
| Timestamp (UTC) | 2026-12-04T18:31:46Z |
| SHA Production ativo | `3d01ba24` |
| Banco | projeto `qygwhuwvilkekfkgoizb` / db `postgres` / hostFp `3c193d95207920e0` |
| Formato | PostgreSQL custom (`pg_dump --format=custom`) |
| Tamanho | 468229 bytes |
| SHA-256 | `f7d00256c12f12edf6b6314cbb4f6a8e85d748eaeb34578b1e3f9f084b869bf5` |
| Localização | `%LOCALAPPDATA%\ApplyFlow\db-backups\2026-12-04\` (fora do Git) |
| `pg_restore -l` | 521 linhas, exit 0 |
| Retenção | operador; sugerido ≥ 7 dias enquanto beta ativo |
| Limitações | Não inclui Auth/Storage/config fora do Postgres; PITR managed não revalidado |

## Restore

| Item | Resultado |
| --- | --- |
| Integridade do arquivo | PASS (`pg_restore -l`) |
| Restore completo com PII | **PENDING** — sem ambiente descartável com controles equivalentes |
| Schema-only em Postgres local | Tentado; SQL Supabase não aplicou limpo no PG local (exit ≠ 0; DB descartado) |
| Drill local anterior | Continua apenas prova de tooling, **não** restore do dump Production |

## Auth isolada

**PENDING.** Projetos Supabase visíveis: ApplyFlow Production ativo; demais produtos inativos. Nenhuma instância de teste ApplyFlow dedicada.

## GO/NO-GO PR

**GO condicional** para abrir PR de release: schema live COMPATIBLE + backup Production gerado e íntegro.

Ainda recomendado antes de merge/publicação: política explícita de restore (ambiente autorizado ou aceite “backup ok / restore PII não validado”) e plano de auth de teste.
