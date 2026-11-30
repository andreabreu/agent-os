---

description: "Task list para UI de workflows e runs no Agent OS"
---

# Tasks: UI de workflows e runs

**Input**: `specs/004-workflow-ui/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Prerequisites**: specs 001 e 002 no `master` (`workflow_versions`, `workflow_runs`, `routine_workflow_targets`) e `plan.md`

**Tests**: incluídos (TDD). Servidor: Vitest com banco real (uma suíte por módulo, sem sleeps > 1 s). UI: Vitest com `// @vitest-environment jsdom`, `createRoot` e `flushSync` (sem testing-library) + funções puras sem DOM.

**Organization**: organizada pelos quatro PRs do `plan.md` (**3a** base, **3b** editor visual, **3c** runs e ações humanas, **3d** gatilhos). Cada PR fica atrás das flags `enableCases` e `enableWorkflowVersions` e é verificável de forma independente.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: paralelizável (arquivos diferentes, sem dependência incompleta)
- **[Story]**: US1 a US8, conforme `spec.md`
- Caminhos relativos à raiz do repositório

---

## Phase 1: PR 3a — Base de dados, contratos e API

**Goal**: migração única (`workflow_drafts`, `workflow_versions.layout`, `routine_workflow_targets.managed_by_workflow`), contratos compartilhados, rotas de rascunho, publicação com layout/`fromDraftRevision`, leitura enriquecida de workflows e runs, e início de run com `newCase`.

### Schema & Shared Contracts

- [X] T001 [P] Criar `packages/db/src/schema/workflow_drafts.ts` conforme `data-model.md` (`id`, `company_id`, `workflow_id` único, `spec`, `layout`, `base_version_id`, `revision`, `updated_by_user_id`, `updated_by_agent_id`, `created_at`, `updated_at`) e exportar em `packages/db/src/schema/index.ts`
- [X] T002 [P] Adicionar coluna `layout` (`jsonb`, anulável) em `packages/db/src/schema/workflow_versions.ts` e coluna `managed_by_workflow` (`boolean`, obrigatório, padrão `false`) em `packages/db/src/schema/routine_workflow_targets.ts`
- [X] T003 Rodar `pnpm db:generate`, manter os cinco snapshots mais novos conforme `rules/database-migration-snapshots.mdc` e validar typecheck de `packages/db`
- [X] T004 [P] Criar `packages/shared/src/workflow-layout.ts` com `workflowLayoutSchema` (`layoutVersion: 1`, até 500 nós, coordenadas finitas em `[-100000, 100000]`, `viewport` opcional) e teste unitário em `packages/shared/src/workflow-layout.test.ts`
- [X] T005 [P] Estender `packages/shared/src/workflows.ts` e `packages/shared/src/workflow-runs.ts` com schemas e tipos de: rascunho (`WorkflowDraft`, `putWorkflowDraftSchema`, `deleteWorkflowDraftSchema`), publicação com `layout`/`fromDraftRevision`, gatilhos (`WorkflowTriggersResponse`, `putWorkflowTriggersSchema`), resumo da lista de workflows (`activeRunCount`, `triggerKinds`), e runs (`newCase`, filtro `workflowId`, `version`, `versionLayout`, `versionSpec`, `currentStepName`, `caseTitle`, `statusSince`); exportar tudo em `packages/shared/src/index.ts`

### Server Services & Routes

- [X] T006 [US6] Criar `server/src/services/workflow-drafts.ts` com `getDraft`, `saveDraft` (concorrência otimista `expectedRevision` → `409 workflow_draft_conflict`, workflow arquivado → `409 workflow_archived`, limite 256 KB → `413`, activity `workflow.draft_saved`) e `discardDraft` (`expectedRevision` opcional, activity `workflow.draft_discarded`)
- [X] T007 [US6] Criar `server/src/routes/workflow-drafts.ts` (`GET/PUT/DELETE /api/workflows/:id/draft`), exigir `enableCases` + `enableWorkflowVersions`, acesso à empresa e permissão de escrita, e montar em `server/src/app.ts`
- [X] T008 [US1] Atualizar `server/src/services/workflow-versions.ts` e `server/src/routes/workflow-versions.ts`: aceitar `layout` e `fromDraftRevision` em `POST /api/workflows/:id/versions` (apagando rascunho na mesma transação se a revisão bater, ou retornando `draftKept: true`) e retornar `layout` em `GET /api/workflows/:id/versions/:version`
- [X] T009 [US8] Atualizar `server/src/services/workflows.ts` e `server/src/routes/workflows.ts`: enriquecer `GET /api/companies/:companyId/workflows` com `activeRunCount` e `triggerKinds` via agregação (sem N+1)
- [X] T010 [US2] [US3] [US8] Atualizar `server/src/services/workflow-runs.ts` e `server/src/routes/workflow-runs.ts`: generalizar início com case novo (`newCase: { title }`) em `POST /api/companies/:companyId/workflow-runs`, aceitar `workflowId` e devolver `currentStepName`, `caseTitle`, `statusSince` em `GET /api/companies/:companyId/workflow-runs`, e incluir `version`, `versionLayout` e `versionSpec` em `GET /api/workflow-runs/:id`
- [X] T011 [P] Atualizar `server/src/routes/openapi.ts` com as rotas de rascunho e os novos campos de workflows e runs
- [X] T012 Criar `server/src/__tests__/workflow-ui-api.integration.test.ts` (banco real) cobrindo rascunhos (criar, conflito 409, arquivado 409, >256 KB 413, descartar), publicação com `layout` e `fromDraftRevision` (com e sem `draftKept`), lista de workflows com `activeRunCount`/`triggerKinds`, e `POST /workflow-runs` com `newCase` + leitura enriquecida

---

## Phase 2: PR 3a — Base de UI, listas e correção de decisões

**Goal**: clientes de API, query keys, invalidação via LiveUpdates, rotas atrás do `WorkflowsExperimentalGate`, item na barra lateral, listas de workflows e runs, e obrigatoriedade por opção (`requiredInputIds`) no `DecisionResolver` e `DecisionCard`.

- [X] T013 [P] [US2] Criar `ui/src/lib/decision-inputs.ts` com `unmetRequiredInputs(decision, optionId, values)` e teste unitário em `ui/src/lib/decision-inputs.test.ts` (SC-005)
- [X] T014 [US2] Atualizar `ui/src/components/DecisionResolver.tsx` e `ui/src/components/DecisionCard.tsx` (e seus testes) para ler `DecisionOption.requiredInputIds` via `unmetRequiredInputs` e mostrar "Obrigatório para esta opção"
- [X] T015 [P] Criar `ui/src/api/workflows.ts` e `ui/src/api/workflow-runs.ts` e registrar chaves em `ui/src/lib/queryKeys.ts`
- [X] T016 [US2] Adicionar ramo `workflow` e `workflow_run` em `invalidateActivityQueries` (`ui/src/context/LiveUpdatesProvider.tsx`) e teste em `ui/src/context/LiveUpdatesProvider.test.ts`
- [X] T017 [US1] [US8] Criar `WorkflowsExperimentalGate` e registrar as rotas (`workflows`, `workflows/:workflowId`, `workflows/:workflowId/versions`, `workflows/:workflowId/runs`, `workflow-runs`, `workflow-runs/:runId`) e redirects em `ui/src/App.tsx`; adicionar item "Workflows" em `ui/src/components/Sidebar.tsx`, `ui/src/components/Sidebar.production.tsx` e `ui/src/components/CoordinatorSidebar.tsx` (visível só com `enableCases && enableWorkflowVersions`)
- [X] T018 [US8] Criar `ui/src/pages/Workflows.tsx` (lista com nome, última versão, arquivado, gatilhos, runs ativos, estado vazio com "Criar workflow" e diálogo de criação) e `ui/src/pages/WorkflowRuns.tsx` (lista da empresa com filtro por estado, case, etapa atual, responsável e tempo no estado), mais shells mínimos de `WorkflowDetail.tsx` e `WorkflowRunDetail.tsx` para rotas válidas
- [X] T019 Verificar PR 3a: `pnpm exec vitest run` nos testes novos/alterados, `node scripts/typecheck-low-memory.mjs` (ou typecheck dos pacotes afetados), `pnpm check:token-gates` e `pnpm verify`

**Checkpoint PR 3a**: base completa de API, listas, navegação atrás das flags e fix de `requiredInputIds`.

---

## Phase 3: PR 3b — Editor visual, rascunhos, versões e simulação (US1, US6, US7)

**Prerequisites**: decisão de R10 (lockfile) aprovada pelo dono do produto antes de adicionar `@xyflow/react`.

- [ ] T020 [US1] Adicionar `@xyflow/react` em `ui/package.json` (carregado via `lazy()`)
- [ ] T021 [P] [US1] Criar `ui/src/lib/workflow-layout.ts` (layout em camadas BFS esquerda→direita) e `ui/src/lib/workflow-graph.ts` (conversão `spec ↔ nós/arestas`, mapeamento de problemas do `@paperclipai/shared` para nós/arestas, renomeação segura de `stepKey`) com testes puros (sem DOM), incluindo teste de desempenho determinístico com 30 etapas (R12 / SC-006)
- [ ] T022 [US1] Criar componentes do editor em `ui/src/components/workflows/`: nós (`TriggerNode`, `StepNode`, `EndNode`), paleta dos 4 tipos de etapa, canvas com validação ao conectar, zoom/fitView/minimap, desfazer/refazer, lista de problemas recolhível e painel lateral da etapa (campos por tipo, seletores reais de agentes/membros/papéis, entradas de etapas anteriores)
- [ ] T023 [US6] Integrar autosave de rascunho (debounce 3 s), detecção de conflito `409` ("Conflito: recarregar"), publicação com `layout` e `fromDraftRevision`, aba de versões em modo leitura com auto-layout para versões sem `layout`, e "Criar rascunho a partir desta" com confirmação
- [ ] T024 [US7] Criar painel "Simular" no editor (roteiro de outcomes por etapa com padrão no primeiro outcome, destaque do percurso no grafo com ordem/tentativa e resultado final)
- [ ] T025 [US1] Modo leitura no celular (`useSidebar().isMobile`) com `InlineBanner` em `WorkflowDetail.tsx`, testes jsdom do editor e stories em `ui/storybook/stories/workflows/`

**Checkpoint PR 3b**: autoria visual completa, rascunhos persistentes, versões e simulação.

---

## Phase 4: PR 3c — Página do run, início de run e ações humanas (US2, US3, US5)

- [ ] T026 [US2] Criar `ui/src/pages/WorkflowRunDetail.tsx` e `ui/src/components/workflow-runs/`: cabeçalho (workflow, versão, link do case, responsável, estado/motivo, cancelar com confirmação, retomar quando permitido), grafo da versão presa em modo leitura com etapa atual destacada, painel da etapa atual (gate via `DecisionResolver`, formulário, etapa humana, agente em execução) e linha do tempo de eventos
- [ ] T027 [US3] Criar diálogo "Iniciar workflow / run" reutilizável (escolher case existente ou criar novo só com título; indisponível com link quando case já tem run ativo) e integrar na página do workflow (`WorkflowDetail.tsx`) e na página do case (`ui/src/pages/CaseDetail.tsx` + seção "Runs")
- [ ] T028 [US5] Criar `ui/src/components/workflow-runs/WorkflowRunStepPanel.tsx` (formulário com validação por campo + etapa humana com escolha de outcome + modo leitura para quem não pode agir) e montar em `ui/src/pages/IssueDetail.tsx` ao lado do `TaskDecisionRecord`
- [ ] T029 [US2] [US3] [US5] Escrever testes jsdom para `WorkflowRunDetail`, `WorkflowRunStepPanel` e início de run, além de stories em `ui/storybook/stories/workflows/`

**Checkpoint PR 3c**: ciclo ponta a ponta de iniciar, acompanhar, aprovar gates, responder formulários e concluir etapas humanas na UI (desktop e celular).

---

## Phase 5: PR 3d — Gatilhos no nó de gatilho e seletor na rotina (US4)

- [ ] T030 [US4] Spike S1: teste de integração confirmando se o handoff da rotina gerenciada para o dono da primeira etapa (mesmo agente) funciona em `case-handoffs.ts`; registrar resultado em `specs/004-workflow-ui/research.md`
- [ ] T031 [US4] Criar `server/src/services/workflow-triggers.ts` e `server/src/routes/workflow-triggers.ts` (`GET/PUT /api/workflows/:id/triggers`, rotina gerenciada em transação, `managedByWorkflow`, activity `workflow.triggers_updated`, reavaliação na publicação de nova versão e ao arquivar), montar em `server/src/app.ts` e documentar em `openapi.ts`
- [ ] T032 [US4] Criar `server/src/__tests__/workflow-triggers.integration.test.ts` (banco real) cobrindo schedule, webhook, api, desligamento, reavaliação ao publicar e suspensão ao arquivar
- [ ] T033 [US4] Criar painel do nó de gatilho em `ui/src/components/workflows/` (Manual sempre ativo, toggles de agendamento/webhook/API, URL e instruções de chamada, estado suspenso) e adicionar seletor de workflow em `ui/src/components/routine-page/RoutineEditDialog.tsx`
- [ ] T034 [US4] Verificação final de toda a fase 3 (`pnpm verify`, `pnpm check:token-gates`, `node scripts/storybook-catalog.mjs`) e registro de evidências
