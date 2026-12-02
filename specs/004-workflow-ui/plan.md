# Implementation Plan: UI de workflows e runs

**Branch**: `feat/workflow-ui` | **Date**: 2026-11-26 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/004-workflow-ui/spec.md`

## Summary

A fase traz a interface completa de workflows no Agent OS:
- editor visual de nós, com rascunho no servidor, versões, simulação e gatilhos;
- início e acompanhamento de runs;
- ações humanas nos runs (gate, formulário, etapa humana).

O servidor ganha só o que a UI precisa: rascunho com controle de concorrência, posições dos nós nas versões, rotas de gatilhos que mantêm uma rotina por workflow, início de run com case novo e campos a mais nas leituras. O motor de execução não muda.

A UI usa `@xyflow/react` (única dependência nova), um layout em camadas próprio e as funções de validação de `@paperclipai/shared`, que são as mesmas do servidor. A tela se atualiza pelos eventos de activity que a UI já recebe. Detalhes e alternativas em [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript (Node ESM no servidor; React 19 + Vite na UI), monorepo pnpm

**Primary Dependencies**:
- servidor: Express, Drizzle ORM e zod;
- UI: TanStack Query 5, react-router 7, componentes shadcn sobre Radix e `@xyflow/react` 12 (nova).

**Storage**: PostgreSQL via `packages/db`. Uma migração no PR 3a (tabela `workflow_drafts`, coluna `workflow_versions.layout`, coluna `routine_workflow_targets.managed_by_workflow`). Nenhum índice novo em tabela existente.

**Testing**:
- servidor: Vitest com banco real, uma suíte por módulo;
- UI: Vitest com `// @vitest-environment jsdom`, `createRoot` e `flushSync` (sem testing-library);
- funções puras (conversão spec↔grafo, layout, mapeamento de problemas, campos obrigatórios por opção) testadas sem DOM;
- Storybook com metadados `parameters.paperclip` para as telas novas.

**Target Platform**: navegador (desktop para editar; celular para acompanhar e agir) e servidor Paperclip

**Project Type**: web app em monorepo (servidor + UI)

**Performance Goals**: desenho de 30 etapas sem atraso perceptível ao arrastar e conectar; validação a cada mudança com debounce curto; página do run atualizada por evento.

**Constraints**:
- company-scoped e activity log em toda mutação;
- sem polling novo;
- tokens e regras do `DESIGN.md`;
- pontos de extensão curtos em `IssueDetail.tsx`, `App.tsx`, `LiveUpdatesProvider.tsx` e nas barras laterais;
- sem política de Cloud no Core;
- lockfile conforme R10.

**Scale/Scope**: dezenas de workflows por empresa, até algumas dezenas de etapas por workflow, centenas de runs por empresa.

## Constitution Check

A constituição do spec-kit segue vazia; os gates vêm de `AGENTS.md` e `rules/*.mdc`:

| Regra | Como o plano cumpre | Status |
| --- | --- | --- |
| Company scope | `workflow_drafts.company_id`; toda rota nova usa `assertCompanyAccess`; a UI usa a empresa selecionada | Passa |
| Contratos sincronizados (5.2) | Rascunho, layout, gatilhos e campos novos passam por db, shared, server e UI no mesmo PR (3a) | Passa |
| `module-boundaries` | Rascunho e gatilhos ficam no módulo de workflows; rotinas continuam donas de disparo e assinatura; a UI concentra a lógica em `ui/src/components/workflows/` e `workflow-runs/` | Passa, com justificativa (tabela abaixo) |
| `api-route-expectations` | Acesso, permissão, activity log e erros consistentes em todas as rotas novas | Passa |
| `ui-render-cost` | Índices por `stepKey`, `useMemo` com dependências estáveis, teste com 30 etapas e contador determinístico (R12) | Passa |
| `database-migration-snapshots` | Uma migração; manter os cinco snapshots mais novos | Passa |
| `test-budget` | Uma suíte de banco por módulo novo; sem sleeps; nada de testes por grep de texto | Passa |
| `pull-request-review` | Arquivos novos abaixo de 1.000 linhas; `IssueDetail.tsx` cresce duas linhas, justificadas | Passa |
| `DESIGN.md` | Só tokens; rodapés de formulário; feedback contextual (`InlineBanner`, `QueryErrorState`, toasts); mobile | Passa |
| Política de lockfile (`doc/ci-workflows.md`) | Aprovado pelo dono do produto (2026-11-30): commitar `pnpm-lock.yaml` no fork enquanto Actions estiver desligado (R10) | Passa |

**Alterações fora do módulo dono** (regra 4, a justificar na PR):

| Arquivo | Mudança | Por que fora do módulo |
| --- | --- | --- |
| `server/src/services/workflow-runs.ts` | `startWorkflowRunFromRoutine` vira um início com case novo, usado pela rotina e pela rota de start | Reaproveita o caminho já testado em vez de duplicar |
| `server/src/services/workflow-routine-targets.ts` | Coluna `managed_by_workflow` e reavaliação da rotina gerenciada ao publicar | Alvo de rotina é do módulo de workflows desde a spec 001 |
| `ui/src/App.tsx`, barras laterais, `LiveUpdatesProvider.tsx` | Registro de rotas, item de navegação, ramo de invalidação | Pontos de registro centrais da UI |
| `ui/src/pages/IssueDetail.tsx`, `CaseDetail.tsx`, `RoutineEditDialog.tsx` | Um componente montado em cada | A tarefa, o case e a rotina são donos da própria página |
| `ui/src/components/DecisionResolver.tsx`, `DecisionCard.tsx` | Obrigatoriedade por opção | Corrige um contrato que já existe em `shared` |

Reavaliação após o desenho: uma pendência (lockfile, R10), que não é violação de código; nada em Complexity Tracking.

## Entrega em PRs

| PR | Conteúdo | Histórias |
| --- | --- | --- |
| **3a** | Base: migração, contratos em `shared`, rotas de rascunho, layout na publicação, campos a mais nas leituras, start com case novo; na UI, clientes de API, query keys, ramo de invalidação, rotas e gate de flag, item na barra, lista de workflows e de runs; correção do `requiredInputIds` no resolvedor | US8, parte de US2 (FR-031) |
| **3b** | Editor visual: conversão spec↔grafo, layout, nós, painel da etapa, validação ao vivo, autosave do rascunho, publicar, versões em leitura, rascunho a partir de versão, simular no grafo; `@xyflow/react` | US1, US6, US7 |
| **3c** | Runs: página do run (grafo, etapa atual, linha do tempo, cancelar, retomar, decidir gate), iniciar run pelo case e pelo workflow, painel na tarefa (formulário e etapa humana), seção de runs no case | US2, US3, US5 |
| **3d** | Gatilhos: rotas de gatilhos e rotina gerenciada (spike S1), painel do nó de gatilho, seletor de workflow na rotina | US4 |

Cada PR fica atrás das flags da spec 001 e é verificável sozinho. O 3c não depende do 3b, porque a página do run desenha o grafo com os mesmos componentes de leitura criados no 3a. A ordem recomendada é 3a, 3b, 3c e 3d.

## Project Structure

### Documentation (this feature)

```text
specs/004-workflow-ui/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── workflow-ui-api.md
│   └── ui-surfaces.md
├── checklists/requirements.md
└── tasks.md              # gerado por /speckit-tasks
```

### Source Code (repository root)

```text
packages/db/src/schema/
├── workflow_drafts.ts                 # novo
├── workflow_versions.ts               # + layout
└── routine_workflow_targets.ts        # + managed_by_workflow

packages/shared/src/
├── workflow-layout.ts                 # schema do layout
├── workflows.ts                       # rascunho, publicar com layout, gatilhos
└── workflow-runs.ts                   # start com newCase, filtros e campos a mais

server/src/
├── services/workflow-drafts.ts        # novo: rascunho com revisão
├── services/workflow-triggers.ts      # novo: rotina gerenciada (PR 3d)
├── services/workflow-versions.ts      # publicar com layout e fromDraftRevision
├── services/workflow-runs.ts          # start com case novo, leituras com versão
├── routes/workflow-drafts.ts          # novo
├── routes/workflow-triggers.ts        # novo (PR 3d)
└── routes/openapi.ts                  # entradas novas

ui/src/
├── api/workflows.ts, workflow-runs.ts # novos
├── lib/workflow-graph.ts              # spec ↔ nós e arestas, mapeamento de problemas
├── lib/workflow-layout.ts             # layout em camadas
├── lib/decision-inputs.ts             # unmetRequiredInputs
├── components/workflows/              # canvas, nós, painel, paleta, problemas, simular, gatilhos
├── components/workflow-runs/          # grafo do run, linha do tempo, painel de etapa, iniciar run
└── pages/Workflows.tsx, WorkflowDetail.tsx, WorkflowRuns.tsx, WorkflowRunDetail.tsx

ui/storybook/stories/workflows/        # histórias das telas novas
```

**Structure Decision**: monorepo existente. O servidor ganha um módulo de rascunho e um de gatilhos dentro do domínio de workflows. A UI ganha pastas próprias e toca as páginas existentes só pelos pontos de extensão listados.

## Riscos e spikes

- **R10, lockfile**: decidir antes do PR 3b.
- **S1, handoff para o dono atual** (PR 3d): confirmar com teste; plano B em research R4.
- **Tamanho do 3b**: o editor é o maior pedaço. Se passar do revisável, dividir em 3b-1 (canvas, conversão, validação, rascunho, publicar) e 3b-2 (versões, simular).
- **Desempenho**: teste de 30 etapas com contador determinístico (R12).

## Complexity Tracking

Sem violações a justificar.
