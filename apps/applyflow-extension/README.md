# ApplyFlow (extensão Chrome)

ApplyFlow é um **copiloto assistido** para o fluxo **LinkedIn Easy Apply**, criado pela DevFlow Labs. Lê rótulos de campos visíveis no modal, gera **sugestões** com base num **perfil profissional** (por defeito um **perfil fictício de demonstração** incluído no pacote, substituível nas opções) e permite **copiar** ou **preencher campo a campo** — **sem enviar candidaturas**.

## Garantia importante

ApplyFlow **não clica em Submit**, **não envia** a candidatura e **não avança** passos automaticamente (**Next**/continuar é sempre manual no LinkedIn). Há preenchimento em lote **apenas de campos seguros**, depois de um clique explícito em «Preencher campos seguros» — nunca Submit, Next, unknown ou factos em falta.

## Dashboard web (métricas no browser)

Existe uma app **Next.js** em `apps/applyflow` que importa o JSON exportado (ex.: backup completo em **Opções › Histórico**) e mostra métricas, funil e tabela. O modo local usa o navegador; o modo V2 opcional usa APIs e persistência por conta. Inclui **dados de demo** fictícios para apresentação. Ver `apps/applyflow/README.md` e `docs/applyflow/`.

## Conta autenticada (cloud V2)

O perfil legado em `chrome.storage.local` **não** é copiado automaticamente para a conta.

Com a extensão **ligada** (grant opaco mintado em `/account` → **Ligar extensão**):

| Operação | Como |
| --- | --- |
| Perfil / CV da conta | Service worker chama `GET /api/applyflow/v2/profile` com Bearer; o painel recebe só o `CandidateProfile` da variante selecionada (não a biblioteca completa) |
| Registar preparação | Service worker cria Job + Application via `POST /api/applyflow/v2/jobs` e `…/applications` (ids estáveis por conta+URL; 409 = reutilização idempotente) |
| Marcar enviada | Só com confirmação explícita de envio externo → `POST …/applications/:id/lifecycle` (`status: applied`) |
| Falha cloud | Não é sucesso; não há fallback silencioso para chaves legadas como autoridade da conta |
| Logout / 401 | Revoga grants no servidor, limpa `chrome.storage.session`, descarta cache da conta (generation fence) |

Sem grant: modo local (perfil e histórico só no browser), como antes.

A extensão tem caminhos de leitura e escrita de contatos via `/api/applyflow/v2/contacts`, condicionados a `contacts:read` / `contacts:write`. Grants legados não ganham essas permissões automaticamente: é necessário reconectar e confirmar os escopos. Respostas inbound continuam fora desse fluxo de sincronização da extensão. Código presente não comprova publicação ou ativação compartilhada.

Em `main` (`cceb4d45`) o pacote é **0.2.1** e o manifesto inclui `https://devflow-applyflow.vercel.app/*`. Em `production` (`3d01ba24`) o pacote permanece **0.2.0**, sem essa permissão de host e sem `scripts/pack-distribution.mjs`. `docs/DISTRIBUTION_READY.md` marca o zip local como pronto e a Chrome Web Store como não enviada. Isso não é publicação.

Matriz completa e isolamento: [`docs/ACCOUNT_CLOUD_SYNC.md`](docs/ACCOUNT_CLOUD_SYNC.md). Publicação / checklist Chrome: `docs/applyflow/ACCOUNT_PERSISTENCE_PUBLICATION_PREP.md`.

**Permissões de host:** build local (`APPLYFLOW_EXTENSION_TARGET` omitido) = `127.0.0.1` / `localhost` nas portas 3010 e 3012. Produção = `https://devflow-applyflow.vercel.app`. Bearer só no service worker (`chrome.storage.session`); content scripts não o recebem.

## Local-first (modo desligado)

- **Armazenamento local:** perfil (Answer Bank), histórico e definições em `chrome.storage.local`.
- **Export / dashboard import:** JSON no browser quando não há conta cloud.
- **IA:** opt-in com chave no cliente.
- Conta cloud é **opt-in** via Ligar extensão — ver `docs/applyflow/ACCOUNT_PERSISTENCE_PUBLICATION_PREP.md`.

## Segurança do autofill (safety gate)

Antes de tocar no DOM, o ApplyFlow avalia **`canAutofillField`** (`src/content/autofill/autofill-safety.ts`):

- **Valor vazio**: bloqueia o preenchimento (mantém apenas **Copiar** se já houver texto noutro cenário ou após edição manual do perfil).
- **Tipo `unknown`** (classificação LinkedIn incerta): exige primeiro **«Confirmar preenchimento»** no cartão; só depois o botão de preenchimento fica disponível com o mesmo clique habitual.
- **Confiança da sugestão ou da classificação `low`**: igual — confirmação explícita obrigatória.
- **`high` / `medium`**: permite **«Preencher»** diretamente (mantendo sempre o clique seu).
- Tipos DOM como **`submit`** / **`button`** / **`next`** (família veto final após resolver o controlo) **nunca** são aceites pelo gate.

Motivos aparecem no cartão em **«Segurança autofill: …»**.

### Baixa confiança ou desconhecido — como validar

1. Ler o motivo cinza/amarelo no cartão.
2. Clicar **«Confirmar preenchimento»** se aceitar o risco.
3. Depois clicar **«Preencher (confirmado)»** (rótulo que deixa explícito que já houve aceite manual).

Para situações muito delicadas pode usar só **Copiar**.

## Auditoria local mínima (sem backend)

Histórico em **`chrome.storage.local`** sob a chave **`APPLYFLOW_AUTOFILL_AUDIT_V1`** (implementação em `src/storage/autofill-audit-storage.ts`), no máximo **100** eventos (os mais recentes).

**Cada evento pode incluir** (conforme disponível): `timestamp`, `jobTitle`, `companyName` (titulo empresa derivados do snippet **já raspado pela extensão** — não guardamos o texto completo da vaga), `fieldType` (tipologia DOM resolvida ou `unresolved`), `classificationType`, `confidence` (da sugestão), `result` (`success` | `failed` | `blocked`) e **`reason`** truncada (sem valores do campo).

### O que **não** é guardado

- Conteúdo da sugestão / valor aplicado (**nunca `suggestedValue`**).
- Etiqueta completa da pergunta (podia conter PII) — apenas `classificationType` e metadados anteriores.
- Texto integral da página da vaga.

### Como limpar a auditoria

- Programaticamente/consola de extensão: `chrome.storage.local.remove('APPLYFLOW_AUTOFILL_AUDIT_V1')` (via DevTools ligado ao service worker/extension context), ou remover a entrada em **`chrome.storage.local`** através de uma ferramenta de inspeção.
- Ou reinstalar/limpar dados da extensão no Chrome (**apaga também o perfil** `APPLYFLOW_PROFILE_V1` se não fizeste cópias).

Estado **Limpar sessão** no painel **não apaga** a auditoria persistente — só reinicia os contadores em memória desta sessão na aba.

## Sessão no painel (memória apenas)

Um bloco no painel mostra, **nesta aba**: preenchidos com sucesso / falhas (DOM/modal) / bloqueados (segurança). **Limpar sessão** zera apenas estes números; não envolve servidor.

## Copiar versus Preencher

| Ação | O que faz |
|------|-----------|
| **Copiar** | Copia o texto da sugestão para a área de transferência (fallback universal). Use quando o formulário usar editores especiais ou o Preencher falhar. |
| **Preencher** | Só quando **clica** neste botão (depois das confirmações de segurança se aplicável): resolve o campo visível, aplica valor com eventos compatíveis com React. Nunca corre sozinho. |

Textos **muito longos** (ex.: carta): o painel sugere usar **Copiar** se suspeitar de editor especial.

## Campos suportados para Preencher

- `input[type="number"]` (anos de experiência)
- `input[type="text"]` e outros `input` tratados como texto (excetuando tipos excluídos)
- `textarea`
- `select` — apenas quando existe **coincidência inequívoca** com a sugestão (valor ou texto da opção)
- grupo **radio** tipo **Sim/Não**, **Yes/No**, valores próximos (com valores `yes/no`, `sim/nao`, etc.)

Campos **hidden**, **disabled**, `submit`/`button`/etc. são **ignorados**.

## Debug

Na página **`linkedin.com`** (consola):

```js
localStorage.APPLYFLOW_DEBUG = "true";
```

Com debug ativo, `[ApplyFlow]` regista resultado do **safety gate**, escrita na **auditoria** e actualização dos **contadores de sessão** — **sem** logar valores completos de sugestão.

Para desativar:

```js
localStorage.removeItem("APPLYFLOW_DEBUG");
```

## O que não faz

- Login/password na extensão (usa grant opaco mintado pelo dashboard).
- Burlar login, CAPTCHA ou limitações do LinkedIn.
- Preencher sem clique seu em **Preencher / Confirmar**, nem campos não visíveis.
- Clicar em Submit / enviar candidaturas automaticamente.
- Sincronizar contatos sem os escopos explícitos necessários, ou sincronizar respostas inbound.

## Answer Bank (Sprint 7.2) — respostas abertas locais

Na página **Opções › Perfil**, a secção **Respostas abertas** guarda até quatro textos longos (`professionalSummary`, `tellUsAboutYourself`, `whyGoodFit`, `availability`) validados no pacote `@devflow/applyflow-core`. Estes campos:

- Ficam **apenas** em `chrome.storage.local` neste navegador — **sem** envio ao DevFlow nem ao LinkedIn por este canal.
- Alimentam **sugestões heurísticas** no painel quando o rótulo do campo Easy Apply corresponde a padrões conhecidos (ex.: «Tell us about yourself», «Why are you a good fit?», disponibilidade / remoto / ambiente anglófono, resumo / cover letter).
- **Não** substituem a IA: a IA continua **opt-in**, separada, e só corre após clique em «Gerar com IA» quando configurada.
- **Não** enviam candidatura nem alteram o safety gate do autofill.

Import/export JSON do perfil inclui `answerBank`. Perfis antigos sem esta chave passam a ter campos vazios após validação.

## Sprint 5 — IA opt-in (OpenAI, local)

Funcionalidade **desactivada por defeito**. Se activar em **Opções › IA**, a extensão pode, **após o seu clique em «Gerar com IA»**, enviar um pedido **HTTPS** à **OpenAI** com:

- Perfil configurável (JSON derivado do `CandidateProfile`, sem bloco de salário no prompt).
- Contexto reduzido da vaga (título, empresa, meta heurística local, excerto limitado do texto já em memória no painel).
- Rótulo / texto visível do campo quando aplicável.

**Nunca** é gravado no histórico de candidaturas: texto gerado completo, cover letter nem prompt. **API key** só em `chrome.storage.local`; export «seguro» de definições mascara a chave; não é registada na auditoria.

**Auditoria IA:** chave `APPLYFLOW_AI_AUDIT_V1`, até **100** eventos (`task`, `result`, `reason` truncado, `generatedLength` — sem corpo da resposta).

Detalhes: [`docs/IA_OPT_IN.md`](docs/IA_OPT_IN.md).

### Limitações e custos

- Consumo **pago** conforme tarifas OpenAI do modelo escolhido.
- Requer rede; falhas **401 / 429 / 5xx** e timeouts mostram mensagem no painel.
- ApplyFlow **continua a não enviar candidaturas** nem a clicar em Submit/Next.

## Perfil local (Sprint 2)

- **`APPLYFLOW_PROFILE_V1`** — perfil validado (`@devflow/applyflow-core`).
- **`APPLYFLOW_SETTINGS_V1`** — `version: 1`, `flags` opcional, **`ai`** opcional (OpenAI opt-in).

Opções da extensão: `chrome://extensions` → ApplyFlow → **Opções**. Export/import do **perfil** mantém apenas **CandidateProfile** validado. Para definições gerais incluindo IA, use **Exportar definições (seguro)** na aba IA (chave mascarada).

## Sprint 4 — Histórico local de candidaturas

Registos apenas no dispositivo, chave **`APPLYFLOW_APPLICATIONS_V1`** (`src/storage/application-storage.ts`), até **500** entradas (as mais recentes primeiro). Dedupe quando existe **`jobUrl`** (URL normalizada, sem `#hash`).

### Como salvar no painel

1. Na página Easy Apply do LinkedIn com o modal aberto, use o bloco **«Histórico local»** no painel ApplyFlow.
2. Escolha o **Estado rápido** (`Revisando`, `Aplicada`, …) — o valor **nunca** é inferido pela extensão; o predefinido ao abrir nova vaga é **Revisando**.
3. **«Salvar no histórico»** grava metadados derivados da página/snippet atual (titulo empresa aproximados, URL, fit heurístico, contagens de campos e da sessão de autofill). **Não** envia candidatura.
4. Se já existir registo para a mesma URL, o registo é **actualizado** (dedupe).

### Estados disponíveis

| Estado | Chave técnica |
|--------|----------------|
| Revisando | `reviewing` |
| Aplicada | `applied` |
| Ignorada | `ignored` |
| Aguardando resposta | `waiting_response` |
| Entrevista | `interview` |
| Teste técnico | `technical_test` |
| Recusada | `rejected` |
| Aprovada | `accepted` |

### Opções › Histórico

Lista com **período** (todos / 7 / 30 / 90 dias) e **estado**, **métricas locais** do funil e chip **«Parada 7+ dias»** na tabela quando aplicável. Notas com blur, alteração de estado, **Limpar histórico**. Exportações:

- **CSV (filtro)** e **JSON (filtro)** — respeitam período **e** estado actualmente seleccionados (a mesma lista que a tabela).
- **Backup JSON completo** — tudo em `chrome.storage` (metadados do modelo).

Colunas CSV: metadados + colunas de **job intelligence** (`seniority`, `roleType`, `workModel`, `contractType`, `englishRequired`, `detectedSkills` em formato `SkillA|SkillB`). Sem coluna de texto bruto da vaga.

## Sprint 4.2 — Job intelligence local (sem IA / sem backend)

- **Core:** `packages/applyflow-core/src/job-intelligence.ts` — `extractJobIntelligence(text)` com texto **normalizado** (PT/EN), lista fixa de **skills** detectadas, senioridade, tipo de papel, modelo de trabalho, contratação, menção a salário/faixa (heurística) e inglês exigido.
- **Persistência:** campo opcional **`jobMeta`** em `ApplyFlowApplication` — só etiquetas enums + lista deduplicada de skills (+ booleanos). **Não** grava texto completo da vaga nem respostas.
- **Painel:** cartão «Inteligência da vaga (local)» com resumo ao ver o modal com campos.
- **Opções › Histórico:** coluna **Intel** com chips compactos + secção de métricas agregadas (top skills, modelos de trabalho, contratação, inglês).

**Privacidade (job intelligence):** inferência só em excerto já no browser para fit/histórico; **sem** servidor DevFlow e **sem** chamadas OpenAI neste caminho (OpenAI só entra se activares IA opt-in e usares «Gerar com IA»).

**Limitações:** regex e palavras‑chave — falsos positivos/negativos; anúncios ambíguos podem ficar em `unknown`.

Documentação técnica: `docs/JOB_INTELLIGENCE.md`.

## Sprint 4.1 — Métricas locais e funil (sem backend)

Implementação em `src/storage/application-metrics.ts`:

- **`computeApplicationMetrics`** — calcula sobre o **mesmo conjunto** mostrado na tabela (**período** × **estado**; se o estado for «Todos», equivale a filtrar só por `createdAt`).
- **Filtro de período** com `getApplicationsByPeriod` (`all` | `7d` | `30d` | `90d`): critério **`createdAt` ≥ limite**.
- **`staleCount` / chip** — estados `reviewing`, `applied`, `waiting_response` com **`updatedAt`** há **≥ 7 dias** relativamente ao momento em que abre Opções → Histórico.
- Taxas (entrevista, teste técnico, aceite, recusado) são **contagens desse estado ÷ total visível** (`total === 0` ⇒ taxas 0). **Fit médio** apenas quando há `fitScore` numérico guardado.

**Privacidade:** apenas números derivados dos metadados que já tinha gravado — sem IA, sem rede, sem notificações de sistema nesta sprint.

**Sprint 4.2:** a mesma função de métricas incorpora **`skillsTop`**, contagens **`byRoleType`**, **`byWorkModel`**, **`byContractType`** e **`englishRequiredCount`** quando existirem `jobMeta` nos registos.

### O que **é** guardado

- `id`, `createdAt`, `updatedAt`, `source` (= `linkedin`)
- `jobTitle`, `companyName` (truncados para armazenamento seguro), `jobUrl`
- `status`, `fitScore` (heurística local sobre texto limitado raspado apenas para calcular score — não persiste esse texto integral)
- `fieldsDetected`, `fieldsFilled`, `blockedCount`, `failedCount`
- `notes` (opcional, editável nas Opções — truncado)
- **`jobMeta`** (opcional, Sprint 4.2): `seniority`, `roleType`, `workModel`, `contractType`, `englishRequired`, `salaryMentioned`, `detectedSkills` — derivados de `extractJobIntelligence` sobre excerto limitado (≤16k) no momento de **Salvar no histórico**

### O que **não** é guardado

- Texto integral da página da vaga
- Sugestões, respostas Easy Apply ou **carta/cover letter completas**
- **Salário** que tenha sido preenchido no formulário
- Rotulos ou valores completos de campos (`suggestedValue`, etc.)

### Garantia — ApplyFlow não envia candidatura

O histórico é **lista local** opcionalmente preenchida por si. Submit / Next continuam apenas no próprio LinkedIn.

### Como limpar o histórico

- Nas **Opções** › **Histórico** → **Limpar histórico**, ou remover a entrada `APPLYFLOW_APPLICATIONS_V1` em `chrome.storage.local` pelo DevTools da extensão.

### Debug

Com `localStorage.APPLYFLOW_DEBUG = "true"` na origem onde corre o código (painel/consola aplicável):

- gravar candidatura (`application saved`), actualização de estado, exclusão e dedupe por URL são registados como metadados (sem valores de formulário).

Documentação complementar: `docs/HISTORICO_LOCAL.md`, `docs/JOB_INTELLIGENCE.md`.

## Content script empacotado (Sprint 2.1)

Build em dois passes (`vite.config.content.ts` depois `vite.config.ts`): `content.js` em **IIFE** monolítico; options/service worker preservam esse ficheiro.

## Instalar e build

```bash
pnpm install
pnpm --filter applyflow-extension build
```

Saída: **`apps/applyflow-extension/dist/`**.

## Testes

```bash
pnpm --filter applyflow-extension test
```

## Carregar no Chrome

`chrome://extensions` → modo programador → **Carregar sem compactação** → pasta `apps/applyflow-extension/dist`.

## Checklist manual Sprint 3 (autofill)

1. `pnpm --filter applyflow-extension build`
2. Recarregar a extensão em `chrome://extensions`
3. Abrir uma candidatura **Easy Apply** e o modal até aparecer perguntas
4. Com o painel ApplyFlow à direita, usar **Preencher** num campo **number** — confirmar número no formulário
5. Para um cartão **low** ou **`unknown`**: confirmar o fluxo **Confirmar preenchimento** → **Preencher (confirmado)**
6. **textarea**, **radio** e **select** quando existirem — se erro, usar **Copiar**
7. Verificar contadores na **sessão** e usar **Limpar sessão**
8. Verificar conscientemente que o ApplyFlow **não** clicou em **Submit** nem em **Next**

## Checklist manual Sprint 4 (histórico local)

1. Painel › **Histórico local**: escolher estado → **Salvar no histórico** → mensagem «Salvo no histórico».
2. Recarregar página / reabrir painel para a mesma vaga → confirmar dedupe pela URL (se disponível).
3. Opções › **Histórico**: **período** e **estado**; verificar **cartões de métricas** e linhas com chip **Parada 7+ dias** (crie um registo antigo com estado «Revisando» e `updatedAt` simulado há 8+ dias usando devtools se necessário).

## Checklist manual Sprint 4.1 (métricas e export)

1. Mudar **Últimos 7 / 30 / 90 dias** e confirmar que os **totais da grelha de métricas** e a **tabela** se alinham (a tabela também filtra pelo **estado**, se não for «Todos»).
2. **Exportar CSV (filtro)** e **JSON (filtro)** com um estado específico seleccionado → ficheiro deve ter apenas as linhas visíveis.
3. **Backup JSON completo** deve incluir todos os registos no storage, independentemente do filtro na UI.
4. Confirmar que **nenhuma** métrica faz pedidos de rede.

## Checklist manual Sprint 4.2 (job intelligence)

1. No Easy Apply com painel em **campos**, verificar o cartão **Inteligência da vaga** (linha tipo Senioridade · papel · modelo · inglês · skills).
2. **Salvar no histórico** e na página **Opções › Histórico** validar chips na coluna **Intel** e métricas agregadas quando existirem dados.
3. **Exportar CSV** e confirmar colunas `seniority`, `detectedSkills` (pipes) **sem** coluna de texto bruto integral.

## Checklist manual Sprint 5 (IA)

1. **Opções › IA** — activar IA, colar API key de teste, **Guardar**; opcionalmente **Testar configuração**.
2. Abrir Easy Apply com campos; no cartão de texto longo ou «desconhecido» relevante, confirmar **«Gerar com IA»** só após clique.
3. Ver **loading**, texto gerado, **Copiar**, **Preencher com texto IA** (respeita safety gate), **Regerar**, **Limpar IA**.
4. No cartão **Fit**, gerar **resumo em bullets** — apenas copiar/limpar (sem preencher formulário).
5. Confirmar no **histórico de candidaturas** que **não** aparece texto gerado pela IA.
6. Em `chrome.storage.local`, verificar `APPLYFLOW_AI_AUDIT_V1` sem payloads completos.

## Limitações conhecidas

- Auditoria só para diagnóstico local; **`reason`** é truncada.
- Histórico de auditoria capado a **100** entradas.
- Histórico de candidaturas capado a **500** registos; dedupe apenas por **`jobUrl`** quando existir.
- **Métricas 4.1** dependem de `createdAt` / `updatedAt` correctos; período **«90d»** não mostra entradas antes do limite mesmo que ainda existam no storage.
- **Job intelligence 4.2** é heurístico — classificações `unknown`, skills em falta ou ruídos em anúncios mistos são normais.
- **Sprint 5 — IA:** dados enviados à OpenAI saem do browser; custos e disponibilidade dependem da conta OpenAI; possível variação de qualidade do modelo.
- **Limpar sessão ≠ limpar auditoria** (ver secção Auditoria); **Limpar histórico** (Sprint 4) é separado.

## Planeamento técnico

`docs/AUTOFILL_ASSISTIDO.md` (Sprint 3 + **3.1**), `docs/HISTORICO_LOCAL.md` (Sprint **4**–**4.2**), `docs/JOB_INTELLIGENCE.md`, `docs/IA_OPT_IN.md` (Sprint **5**).

## Segurança e ética

Envio humano; sem mass apply; sem rodeio de CAPTCHA.
