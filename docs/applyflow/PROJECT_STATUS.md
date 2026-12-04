# ApplyFlow — release candidate status

Revisão em **2026-12-04**. Branch local `release/applyflow-security-matching-baseline-production`.

Esta página descreve o **release candidate** composto a partir de `origin/production`, com patches seletivos de segurança, matching, documentação e scripts de governança do ApplyFlow. **Não** é evidência de deploy Production, merge em `production`, nem liberação de coorte.

## 1. Referência

| Linha | SHA | Nota |
| --- | --- | --- |
| Base `origin/production` | `3d01ba24fe514abf9bda60b77f669484240e42c3` | Deploy Production ativo conhecido |
| Release candidate (esta branch) | tip local da branch | Autoridade: git rev-parse HEAD após validação |

## 4. Schema e migrations

Compatibilidade **versionada**: o diff do RC vs `production` não adiciona migrations Prisma novas nos commits cherry-picked (#303/#304/#306).

Compatibilidade **comprovada no banco de produção**: **não** validada nesta sessão (sem acesso remoto).

## 5. Extensão

RC mantém `apps/applyflow-extension` em **0.2.0** (igual a production). Compatibilidade 0.2.0/0.2.1 fica como gate operacional futuro, fora deste candidato.

## 6. Restrições

- Sem push / PR / merge em `production` nesta sessão.
- Sem deployment / alteração Vercel.
- Sem banco remoto / providers pagos / convites.
- Backup operacional e auth Supabase real permanecem pendentes antes de qualquer release.

## 7. Próximo passo operacional (não executado aqui)

1. Validação local do tip do RC (core, app, E2E, gates).
2. Backup atualizado de produção + restore validado.
3. Verificação do schema publicado vs migrations do tip.
4. Auth real + smoke + rollback plan.
5. Decisão explícita sobre extensão.
6. Só então abrir PR de release (execução futura).
