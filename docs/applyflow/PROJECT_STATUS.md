# ApplyFlow — baseline consolidada

Revisão em **2026-12-04**. Esta página descreve a baseline de código em `main` após a integração técnica de segurança, matching e governança de deployment. **Não** é evidência de deploy Production, de usuários ativos nem de receita.

## 1. Referência

| Linha | SHA | Commit | Nota |
| --- | --- | --- | --- |
| `main` / `origin/main` (pré-docs) | `1cfd6a0a1d2b6682766a8e0d23c6621cb17eddf5` | Merge #304 matching | Segurança #303 e governança #306 já incorporadas |
| `production` / `origin/production` | `3d01ba24fe514abf9bda60b77f669484240e42c3` | Merge #302 | Deploy Production ApplyFlow ainda neste SHA |

`main` e `production` permanecem divergentes. Patches em `main` **não** estão publicados no alias Production do ApplyFlow.

PRs técnicos integrados nesta recuperação:

| PR | Tema | Estado em `main` |
| --- | --- | --- |
| #306 | Detector compartilhado / isolamento cross-product | Integrado (`2b59fa3f`) |
| #303 | Isolamento local / guards de ambiente | Integrado (`bc167923`) |
| #304 | Inventário de stack ≠ experiência obrigatória de LLM | Integrado (`1cfd6a0a`) |
| #305 | Esta documentação | Em integração |

## 2. Estágio do produto

Beta fechado por convite, capacidade aprovada de **10–50** pessoas. Cadastro público não está aprovado. SaaS pago não está aprovado.

O último log de coorte versionado, [`COHORT1_OPERATOR_LOG.md`](./COHORT1_OPERATOR_LOG.md), registra a onda 1 contra o SHA `18cf6620` com zero pessoas contactadas e zero contas ativadas. Esta revisão não consultou o ambiente publicado, então esse zero não é uma contagem atual.

## 3. Escopo implementado no código

Presença em `main` não significa recurso ligado para usuários no deploy Production.

| Área | Onde | Em `main` | Em Production ApplyFlow | Ligado por flag | Nota |
| --- | --- | --- | --- | --- | --- |
| Isolamento local / guards | `db-target-guard`, `runtime-db-guard`, `test-process-guard`, Playwright | Integrado (#303) | Ainda no SHA `3d01ba24` | `APPLYFLOW_DB_TARGET` / guards | Docs em [`LOCAL_ENVIRONMENT.md`](./LOCAL_ENVIRONMENT.md) |
| Extração LLM obrigatória | `extract-job-requirements.ts` + testes | Integrado (#304) | Ainda no SHA `3d01ba24` | Não | Inventário de stack não vira requisito automático; Wagmo: score 100 + `needs_info` |
| Governança de deploy | `scripts/devflow-vercel-ignore.mjs` | Integrado (#306) | N/A (script de ignore) | Config Vercel por projeto | FIN/Portal em hold `exit 0` |
| Descoberta / match / fila / V2 | árvore ApplyFlow | Presente | Árvore do SHA `3d01ba24` | Flags V2 / TheirStack | Não republicado |
| Extensão | `apps/applyflow-extension` | `0.2.1` | `0.2.0` | Grant / escopos | Não publicada na Chrome Web Store nesta execução |

## 4. Flags e custo

- `APPLYFLOW_PERSISTENCE_V2` só liga com o valor `true`. Fora isso o modo é local.
- Com a flag ligada, rollout fechado ou conta fora da allowlist não cai de volta para escrita local se a conta já é `v2_cloud` (`v2_paused` ou `v2_read_only`).
- `isTheirStackSearchEnabled` fica desligado em `VERCEL_ENV=production|preview`.
- `APPLYFLOW_E2E` e o segredo de E2E são de teste. Não entram em deploy.

Isolamento local e guards estão em `main` via #303. Nenhum valor de ambiente ou fingerprint de produção é impresso aqui.

## 5. Diferença entre desenvolvimento e produção

O deploy Production do ApplyFlow segue a branch `production` (`3d01ba24`), não `main`.

Em `main` e ainda **não** publicados via alias Production ApplyFlow:

- guards e documentação de ambiente local (#303);
- correção de matching / requisitos LLM (#304);
- documentação operacional desta página (#305);
- detector compartilhado e docs de isolamento (#306);
- diferenças históricas de CI e extensão `0.2.1` já presentes em `main` antes desta recuperação.

Financeiro e Portal permanecem com builds automáticos suspensos (`Ignored Build Step = exit 0`) por drift acumulado. WhatsApp esteve sob a mesma contenção durante os merges; o estado operacional definitivo do ignore do WhatsApp é registrado no relatório de integração, não como publicação de produto.

## 6. Extensão

Versão de pacote em `main`: `0.2.1`. Em `production`: `0.2.0`.

`DISTRIBUTION_READY.md` (somente `main`) declara pacote local pronto e Chrome Web Store não enviada. Esta revisão não empacotou o zip, não instalou no Chrome e não consultou a loja.

## 7. Arquitetura

- `apps/applyflow`: Next.js, UI, auth Supabase, APIs e scripts.
- `packages/applyflow-core`: decisão, elegibilidade, fila, pack e networking.
- `apps/applyflow-extension`: assistência no LinkedIn. Não envia a candidatura.
- Postgres via Prisma só no modo V2. O modo local usa o navegador.
- Salvar vaga não cria candidatura enviada. O envio externo continua humano.

## 8. Segurança e privacidade

- Conta de escrita cloud sai da sessão, não do corpo do pedido.
- Chaves de provider ficam no servidor.
- Texto de CV não vai no payload de descoberta.
- Contatos da extensão exigem `contacts:read` / `contacts:write`.
- Guards de ambiente local/testes em `main` recusam alvos remotos conhecidos e fingerprints de produção.
- CSRF amplo, CSP estrita e exclusão self-service continuam adiados no documento de prontidão.
- Autenticação Supabase real **não** foi revalidada nesta integração.

## 9. Testes desta revisão

Histórico da consolidação de 2026-12-02 (checkout local, sem banco remoto):

| Comando | Exit | Resultado |
| --- | --- | --- |
| `pnpm --filter @devflow/applyflow-core test` | 0 | 52 arquivos, 677 testes (depois 679 com matching) |
| Typecheck/build core e app | 0 | sem erros após build do core |
| Vitest extensão | 0 | 149 testes |
| Suíte oficial do app com isolamento local | 0 | 1626 aprovados / 14 skips F3.5 |

Não executado de propósito na consolidação original: providers pagos, banco remoto, `beta:check`, backup drill.

CI dos PRs #303 e #304 após atualização contra `main` ficou verde (`test-applyflow` required). CI deste PR documental é a fonte atual para o merge #305.

Autenticação dos E2E permanece sintética. Login Supabase real não foi exercitado.

## 10. Restrições operacionais

- Não convidar a coorte com base neste documento.
- Não apontar teste destrutivo para o banco de produção.
- TheirStack permanece desligado em deploy compartilhado.
- Backup citado no runbook é o dump de 2026-10-02. Não cobre o schema posterior. **Backup operacional pendente** antes de release ApplyFlow.
- PITR gerenciado continua não verificado.
- Não tratar patches de `main` como publicados.

## 11. Beta fechado

Aprovado como capacidade (**10–50**), não como operação comprovada hoje. O checklist do runbook continua marcado para um SHA antigo de coorte. A caixa de contas piloto segue aberta.

## 12. Pendências

- Preparar release ApplyFlow `main` → `production` com decisão humana (schema, backup, smoke, auth real, extensão).
- Levar a extensão 0.2.1 pelo fluxo de release, com revisão humana; não publicar nesta execução.
- Repetir backup e smoke no SHA que estiver publicado antes de convites.
- Observar uma coorte real e registrar o log sem PII.
- Releases independentes de Financeiro e Portal (ainda em hold).
- Decidir o ignore definitivo do WhatsApp com separação Production vs Preview.

## 13. Riscos

- Production ApplyFlow permanece em `3d01ba24` enquanto `main` já contém segurança e matching.
- A extensão publicada, se alguém instalou o artefato 0.2.0, não declara o host canônico que 0.2.1 declara.
- Contagens de teste locais não descrevem o deploy.
- Previews Vercel sem `VERCEL_GIT_PREVIOUS_SHA` falham aberto (`UNKNOWN` → build) no detector compartilhado.

## 14. Próximo passo

Planejar a release ApplyFlow a partir da baseline integrada de `main`, sem merge automático de `main` em `production`. Não abrir convite, deploy Production, migration remota nem publicação da extensão até backup do SHA publicado e decisão explícita.

## 15. Classificação do estado

| Estado | O que é |
| --- | --- |
| Presente em `main` | Segurança #303, matching #304, governança #306; documentação #305 nesta integração. |
| Presente em `production` | SHA `3d01ba24`. Alias Production ApplyFlow inalterado nesta execução. |
| Publicado | Não. Patches de `main` não foram promovidos. |
| Financeiro / Portal | Builds automáticos suspensos (`exit 0`). |
| Extensão | `0.2.1` em `main`, `0.2.0` em `production`; Chrome Web Store não enviada. |
| Beta | Capacidade 10–50; autenticação real não validada; backup operacional pendente. |
| Validação operacional remota | Contenção de deployments verificada por aliases; coorte não recontada. |
