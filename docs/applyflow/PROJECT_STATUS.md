# ApplyFlow — baseline consolidada

Revisão em **2026-12-02**. Esta página descreve o checkout local depois da sincronização por fast-forward. Não é evidência de deploy, de usuários ativos nem de receita.

## 1. Referência

| Linha | SHA | Commit | Data do commit |
| --- | --- | --- | --- |
| `main` / `origin/main` | `cceb4d4542fe3d822ca197153ba7de7c649463df` | Merge pull request #301 | 2026-11-23 |
| `production` / `origin/production` | `3d01ba24fe514abf9bda60b77f669484240e42c3` | Merge pull request #302 | 2026-11-24 |

Antes desta revisão, `main` local era `0a61625c` (108 commits atrás) e `production` local era `18cf6620` (99 commits atrás). As duas pontas continuam divergentes: 58 commits só em `main`, 45 só em `production`. Não foram igualadas.

A revisão original permanece em `docs/applyflow-baseline-consolidation` (`ba27bbc3`). Esta branch de integração, `docs/applyflow-current-baseline`, parte de `origin/main` e não incorpora os commits de segurança nem de matching.

## 2. Estágio do produto

Beta fechado por convite, capacidade aprovada de **10–50** pessoas. Cadastro público não está aprovado. SaaS pago não está aprovado.

O último log de coorte versionado, [`COHORT1_OPERATOR_LOG.md`](./COHORT1_OPERATOR_LOG.md), registra a onda 1 contra o SHA `18cf6620` com zero pessoas contactadas e zero contas ativadas. Esta revisão não consultou o ambiente publicado, então esse zero não é uma contagem atual.

## 3. Escopo implementado no código

A árvore de `apps/applyflow` e de `packages/applyflow-core` é a mesma em `main` e `production`, fora dos arquivos de CI listados na seção 5. Presença nas duas árvores não significa que o recurso esteja ligado para usuários.

| Área | Onde | `main` | `production` | Ligado por flag | Validação desta revisão |
| --- | --- | --- | --- | --- | --- |
| Descoberta | Jobgether, Remote OK e TheirStack em `apps/applyflow/src/lib/job-sources` | Implementada | Mesma árvore | TheirStack desligado em deploy compartilhado | Não executada contra providers |
| Requisitos obrigatórios | `extract-job-requirements.ts`, `application-gates.ts`, `evaluate-job-decision-v2.ts` | Implementada | Mesma árvore | Não | Coberta pelo Vitest do core |
| Match determinístico | `evidence-matching.ts`, `evaluate-job-match.ts` | Implementada | Mesma árvore | Não | Coberta pelo Vitest do core |
| Fila derivada | `opportunity-queue.ts`; status `reviewing`, não a decisão de match | Implementada | Mesma árvore | Não | Teste de navegação da fila no slice do app |
| Elegibilidade, inclusive LATAM | `job-eligibility.ts` | Implementada | Mesma árvore | Não | Coberta pelo Vitest do core |
| Candidatura manual e URL oficial | `manual-application-action.tsx`, `official-apply-url-field.tsx`, `withOfficialApplyUrl` | Implementada | Mesma árvore | Não | Teste do campo de URL no slice do app |
| Ciclo Application/Job | `application-lifecycle-transaction.test.ts`, eventos em `lifecycle-event.ts` | Implementada | Mesma árvore | Persistência cloud depende do gate V2 | Transição coberta em memória |
| Persistência local | modo `v1` quando a flag global está off | Implementada | Mesma árvore | Default | Gate de dashboard coberto em memória |
| Persistência por conta | `resolve-persistence-access.ts` | Implementada | Mesma árvore | `APPLYFLOW_PERSISTENCE_V2=true` + rollout + `pilotEligible` + ativação | Matriz pura coberta; Postgres não |
| Auth e isolamento | conta derivada no servidor; testes de serviço recusam a conta B | Implementada | Mesma árvore | Sessão Supabase no modo cloud | Serviço de Job em memória; E2E de tenant não rodou |
| Concorrência | `expectedVersion` / OCC nos repositórios | Implementada | Mesma árvore | Não | Suíte Postgres `AF-REL-001` não rodou |
| Privacidade de CV e perfil | busca não envia texto de currículo; contatos locais ou registro por conta | Implementada | Mesma árvore | Conta cloud só no V2 canônico | Copy de privacidade coberta; runtime publicado não |
| Extensão | `apps/applyflow-extension` | 0.2.1 | 0.2.0 | Grant opaco e escopos | Vitest da extensão em `main` |

Networking (contatos, fila, `manualMatchOverride`, importação de pipeline) está na árvore atual. O commit antigo `50889dea` não acrescenta uma linha de produto separada; ver a avaliação desse WIP no relatório da recuperação.

## 4. Flags e custo

- `APPLYFLOW_PERSISTENCE_V2` só liga com o valor `true`. Fora isso o modo é local.
- Com a flag ligada, rollout fechado ou conta fora da allowlist não cai de volta para escrita local se a conta já é `v2_cloud` (`v2_paused` ou `v2_read_only`).
- `isTheirStackSearchEnabled` fica desligado em `VERCEL_ENV=production|preview`. Localmente, com a flag ausente e com `THEIRSTACK_API_KEY` presente, o código permite a busca. Não há limite distribuído.
- `APPLYFLOW_E2E` e o segredo de E2E são de teste. Não entram em deploy.

Na revisão original, o `.env.local` local apontava para um host remoto e havia chave de TheirStack. Esse arquivo não entra neste PR. O isolamento posterior e os guards estão propostos no PR de segurança, junto com `LOCAL_ENVIRONMENT.md`. Este texto não trata esse isolamento como já presente em `main`. Nenhum valor de ambiente é impresso aqui.

## 5. Diferença entre desenvolvimento e produção

`git diff --stat production main` em `apps/applyflow`, `packages/applyflow-core`, `apps/applyflow-extension`, `docs/applyflow` e `.github/workflows` altera 19 arquivos. O core de produto não está nessa lista.

Só em `main`:

- extensão 0.2.1: host `https://devflow-applyflow.vercel.app/*`, `scripts/pack-distribution.mjs`, `docs/DISTRIBUTION_READY.md`;
- governança de CI: `scripts/ci/assert-vitest-json-passed.cjs` e o teste correspondente;
- `docs/applyflow/CI_BRANCH_PROTECTION_PLAN.md`, `docs/applyflow/releases/V2_QA_PILOT.md` e o trecho de gate estrito em `TESTING.md`.

`production:.github/workflows/ci.yml` dispara `pull_request` também para a branch `production`. O mesmo arquivo em `main` só lista `main` e `master`. O commit que adiciona esse gatilho (`591e2c2c` em `origin/fix/applyflow-production-pr-ci-trigger`) está em `production` e não está em `main`.

Não havia pull request aberto do ApplyFlow no momento da revisão. Os PRs de isolamento, matching e documentação são propostas em draft contra `main` e não estão mergeados.

## 6. Extensão

Versão de pacote em `main`: `0.2.1`. Em `production`: `0.2.0`.

`DISTRIBUTION_READY.md` (somente `main`) declara pacote local pronto e Chrome Web Store não enviada. O checklist de escrita cloud no piloto está `NOT_EXECUTED`. Esta revisão rodou o Vitest da extensão; não empacotou o zip, não instalou no Chrome e não consultou a loja.

## 7. Arquitetura

- `apps/applyflow`: Next.js 16, UI, auth Supabase, APIs e scripts.
- `packages/applyflow-core`: decisão, elegibilidade, fila, pack e networking.
- `apps/applyflow-extension`: assistência no LinkedIn. Não envia a candidatura.
- Postgres via Prisma só no modo V2. O modo local usa o navegador.
- Salvar vaga não cria candidatura enviada. O envio externo continua humano.

As linhas `main` e `production` publicam o mesmo corte funcional do app por SHAs diferentes. Releases históricas usam branches `release/applyflow-*`.

## 8. Segurança e privacidade

- Conta de escrita cloud sai da sessão, não do corpo do pedido.
- Chaves de provider ficam no servidor.
- Texto de CV não vai no payload de descoberta.
- Contatos da extensão exigem `contacts:read` / `contacts:write`; grant antigo não ganha esses escopos.
- CSRF amplo e CSP estrita continuam adiados no documento de prontidão.
- Exclusão self-service continua adiada.

## 9. Testes desta revisão

Ambiente: checkout local, `node_modules` já presente, `pnpm@10.29.3` via o `pnpm.cmd` do usuário. Nenhuma instalação nova. Nenhum banco foi aberto.

| Comando | Exit | Resultado |
| --- | --- | --- |
| `pnpm --filter @devflow/applyflow-core test` | 0 | 52 arquivos, 677 testes |
| `pnpm --filter @devflow/applyflow-core exec tsc --noEmit -p tsconfig.json` | 0 | sem erros |
| `pnpm --filter @devflow/applyflow-core build` | 0 | `dist/` local, gitignored; necessário porque o typecheck do app lê `dist` |
| `pnpm --filter applyflow exec tsc --noEmit -p tsconfig.json` | 0 | depois do build do core; a primeira tentativa falhou com `dist` desatualizado |
| `pnpm --filter applyflow exec eslint "src/**/*.{ts,tsx}"` | 0 | sem erros |
| `pnpm --filter applyflow-extension test` | 0 | 30 arquivos, 149 testes |
| Vitest do app sem `setupFiles` e sem `.env.local`, 7 arquivos | 0 | 69 testes: acesso de persistência, lifecycle transacional, privacidade, dashboard, job service, fila, URL oficial |

Não executado, de propósito:

- `pnpm --filter applyflow test` — o setup carrega `.env.local`, classificado como pooler de produção;
- `test:e2e`, `test:e2e:v2`, `beta:check`, `backup:drill`, `db:migrate`, `ci:release-gates`;
- qualquer chamada a Jobgether, Remote OK, TheirStack, Supabase ou Vercel.

Os números históricos de [`TESTING.md`](./TESTING.md) (`f599ea03`) permanecem histórico.

Validações locais posteriores, ainda não reproduzidas pelo CI deste PR:

- Core: 679 testes, depois da correção de extração proposta.
- Suíte oficial do app, com ambiente local isolado: 1626 aprovados e 14 skips do E2E F3.5, que só roda com `APPLYFLOW_F3_5_E2E=1`.
- Extensão: 149 testes na revisão anterior. Build local 0.2.1, sem publicação.
- E2E local-first: 5. E2E V2: 10. O E2E não foi repetido depois da correção de matching.
- A fatia de 69 testes sem `setupFiles` não substitui a suíte oficial.
- Autenticação dos E2E é sintética. Login Supabase real não foi exercitado.

## 10. Restrições operacionais

- Não convidar a coorte com base neste documento.
- Não apontar teste destrutivo para o banco de produção. O guard já versionado recusa o host de produção conhecido.
- TheirStack permanece desligado em deploy compartilhado.
- Backup citado no runbook é o dump de 2026-10-02. Não cobre o schema posterior. O arquivo não foi reaberto nesta revisão.
- PITR gerenciado continua não verificado, como já diz o runbook de migração.

## 11. Beta fechado

Aprovado como capacidade, não como operação comprovada hoje. O checklist do runbook continua marcado para `18cf6620`. A caixa de contas piloto segue aberta.

## 12. Pendências

- Levar a extensão 0.2.1 para a linha `production` pelo fluxo de release já usado, com revisão humana.
- Decidir se o gatilho de CI para pull requests contra `production` deve existir também no workflow de `main`.
- Repetir backup e smoke no SHA que estiver publicado antes de convites.
- Observar uma coorte real e registrar o log sem PII.
- Tratar `feat/applyflow-networking-outreach` como arquivo: o conteúdo de ApplyFlow já está em `main` em forma igual ou mais nova, e a branch ainda carrega três commits de WhatsApp.

## 13. Riscos

- O risco de um `.env.local` remoto foi tratado no trabalho local de isolamento e está proposto no PR de segurança. Não faz parte deste diff.
- A correção que separa inventário de stack de experiência obrigatória de LLM está proposta no PR de matching. Não faz parte deste diff.
- A extensão publicada, se alguém instalou o artefato 0.2.0, não declara o host canônico que 0.2.1 declara.
- TheirStack pode ser chamado em runtime local porque a chave está presente e a flag não força `false`.
- Contagens de teste locais não descrevem o deploy.
- Branches antigas estão checked out em outros worktrees. Apagá-las agora quebraria esses diretórios.

## 14. Próximo passo

Este PR precisa de revisão final depois que os PRs de segurança e matching forem integrados, para registrar os SHAs efetivos. Não fazer merge de `main` com `production`. Não abrir convite, deploy nem migration até haver backup do SHA publicado e uma decisão explícita sobre a extensão 0.2.1.

## 15. Classificação do estado

| Estado | O que é |
| --- | --- |
| Presente em `main` | SHA `cceb4d45`. App e core iguais a `production`, com as diferenças de CI e extensão da seção 5. |
| Presente em `production` | SHA `3d01ba24`. O deploy de produção do ApplyFlow segue a branch `production`, não `main`. |
| Alterações locais preservadas | Documentação original em `ba27bbc3`; isolamento em `148e1d81`; matching original em `e91e6d9f`. |
| Propostas em PR | Isolamento, extração de requisito LLM e esta documentação. Nenhuma está integrada. |
| Validação local | Seção 9. Não é CI nem produção. |
| Validação de CI | Ainda não existe para estes PRs no momento em que o texto foi escrito. |
| Validação operacional remota | Não executada. Coorte não recontada. Backup de 2026-10-02 não refeito. |
| Planejado | Extensão 0.2.1 ainda não publicada. Convite do beta não autorizado. A capacidade prevista de 10–50 pessoas não é contagem de usuários ativos. |
