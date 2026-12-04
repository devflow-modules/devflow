# ApplyFlow — operational gates for release candidate

Revisão em **2026-12-04**. Candidato local `release/applyflow-security-matching-baseline-production` @ `909f3d2fa96db8acff2b60284395fa905f8c612c`.

Este documento registra gates operacionais **pré-publicação**. Não é evidência de deploy Production.

## 1. Inventário de testes (reconciliação)

| Contagem | Origem | Classificação |
| --- | --- | --- |
| App 1605 PASS / 14 skip (RC) | Suíte oficial no tip do RC | Baseline do candidato |
| App 1626 PASS (main, histórico) | Contagem anterior em `main` | **Diferença de metodologia / conjunto** — não regressão de composição do RC |
| Arquivo só em `main` | `src/lib/ci/assert-vitest-json-passed.test.ts` | Exclusão intencional (helper de CI de main; fora do escopo do RC baseado em production) |
| Governance 14 vs 16 | `devflow-vercel-ignore.test.mjs` (14) + `applyflow-vercel-ignore.test.mjs` (2) | **Metodologia** — no RC, `node --test` nos dois arquivos = **16 PASS** |
| E2E logout flake | `closed-beta-funnel` logout → `/account` | Flake; retry PASS; sem evidência de regressão dos patches #303/#304 |

Não foram importados testes de `main` fora do escopo do RC.

## 2. Schema Production

| Item | Resultado |
| --- | --- |
| `schema.prisma` RC vs `origin/production` | Idêntico (mesmo blob git) |
| Migrations versionadas | 8 em ambas as pontas; **nenhuma migration nova** no RC |
| Inspeção live `_prisma_migrations` / tables / RLS | **INSUFFICIENT EVIDENCE** — `DIRECT_URL`/`DATABASE_URL` no backup operacional local estão como placeholders `[SENSITIVE]`, sem credencial utilizável nesta sessão |
| Projeto Supabase (marcador público) | `qygwhuwvilkekfkgoizb` (docs / `NEXT_PUBLIC_SUPABASE_URL`) |
| Classificação | **COMPATIBLE (versionado)** + **INSUFFICIENT EVIDENCE (live)** |

## 3. Backup Production

| Item | Resultado |
| --- | --- |
| Dump 2026-10-02 | Insuficiente (já documentado) |
| Novo dump nesta sessão | **PENDING / bloqueado** — sem `DIRECT_URL` operacional não redigido |
| Mecânica local (`pnpm backup:drill`) | PASS — dump local + restore drill; SHA-256 `52e73c6d5db61455704200008893876065a29d87aa427f650ada2ef2be32a5c9` |
| Limitações | Dump Postgres ≠ backup integral Auth/Storage/config Supabase; PITR managed não revalidado |

Armazenamento previsto (quando credencial existir): fora do Git, sob controle do operador (ex. `%LOCALAPPDATA%\ApplyFlow\db-backups\`), com checksum e retenção ≥ 7 dias.

## 4. Restore

| Item | Resultado |
| --- | --- |
| Restore de dump Production com PII | **Não executado** — sem dump novo; ambiente local não tratado como equivalente a controles de PII de produção |
| Validação estrutural de tooling | PASS via drill local descartável |
| Classificação | Backup Production **não validado para recuperação**; tooling de restore **provado localmente** |

## 5. Autenticação real

| Ambiente | Estado |
| --- | --- |
| Sessão sintética / E2E | Já coberta no RC (não substitui auth real) |
| Supabase isolado / staging dedicado | **Não disponível** nesta sessão |
| Production Auth | **Não autorizado** sem autorização adicional explícita |
| Classificação | **PENDING** |

## 6. Smoke

| Tipo | Estado |
| --- | --- |
| Smoke local do candidato | Coberto por build + suítes + E2E locais |
| Smoke remoto do SHA `909f3d2f` | **Não aplicável** — sem deployment desse SHA |
| Smoke pós-deploy (futuro) | Checklist abaixo |

Checklist pós-deploy (somente após publicação autorizada):

1. Disponibilidade `/` e `/login`
2. Auth login/logout (conta teste)
3. Discover → save → queue → readiness → candidatura manual
4. Matching / requisitos obrigatórios (fixture controlada)
5. Persistência V2 se flag ligada (conta piloto)
6. Providers pagos **off** em production/preview compartilhado
7. Logs sem PII/segredos; aliases Production esperados

Escrita em Production: **não** nesta sessão.

## 7. Extensão

| Artefato | Host canônico |
| --- | --- |
| RC / production `0.2.0` | Somente localhost `3010`/`3012` + LinkedIn + OpenAI |
| `main` `0.2.1` | Acrescenta `https://devflow-applyflow.vercel.app/*` |

**Veredito:** `0.2.1` é melhoria/correção de host para o alias canônico; **não** é dependência obrigatória desta release de código se o beta continuar só com uso local da extensão. Para expansão do beta contra o host Vercel, tratar `0.2.1` como pré-requisito de distribuição **separado**.

## 8. Rollback (não executado)

Deployment Production ApplyFlow ativo (alias): `dpl_ATDgMf4ayVu6zhpysCBnkQAiajik` @ SHA `3d01ba24`.

Procedimento futuro:

1. Recolocar alias Production no deployment anterior (`3d01ba24`) se o novo deploy for o problema.
2. Feature flags (`APPLYFLOW_PERSISTENCE_V2`, rollout) — reverter configuração sem assumir rollback de dados.
3. Banco: RC **não** introduz migration nova; rollback de app **não** exige downgrade de schema para este candidato.
4. Dados criados pós-publicação **não** são revertidos por rollback de código.
5. Extensão: permanece `0.2.0` neste candidato.

## 9. Próximas ações bloqueantes

1. Fornecer `DIRECT_URL` Production em arquivo operador protegido (não Git; não placeholder).
2. Executar dump lógico + `pg_restore -l` + política de retenção.
3. Decidir ambiente autorizado para restore (ou aceitar “backup feito / restore não validado com PII”).
4. Disponibilizar Supabase de teste isolado para auth real.
5. Só então abrir PR de release.
