# Research: UI de workflows e runs

Levantamento no `master` (`4c13d756f8`), depois do merge das specs 001 e 002. Itens marcados "Spike" têm uma pergunta aberta, resolvida no início do PR indicado no plano.

## R1. Biblioteca do editor visual

- **Decisão**: `@xyflow/react` (React Flow 12), licença MIT, como única dependência nova da UI.
- **Por quê**: cobre o que a spec pede (nós e saídas arrastáveis, ligações validadas, zoom, ajuste à tela, minimapa) e roda com React 19, que a UI usa (`react ^19.2.8`). Nós são componentes React comuns, então usam os tokens do `DESIGN.md`.
- **Carregamento**: a página do editor e a do run carregam a biblioteca por `lazy()`, como as demais páginas do `App.tsx`, para não pesar no bundle inicial.
- **Alternativas**: Mermaid (já na UI) desenha grafos, mas não edita; um editor próprio em SVG custaria muito mais do que a dependência; Rete.js e JointJS são mais pesados ou têm licença comercial em partes.

## R2. Layout automático

- **Decisão**: disposição em camadas própria, em `ui/src/lib/workflow-layout.ts`: profundidade a partir do gatilho por busca em largura, ignorando arestas de volta (ciclos de revisão), colunas da esquerda para a direita e ordem estável dentro da coluna. Função pura, testada sem DOM.
- **Por quê**: workflows desta fase são pequenos e quase lineares, sem paralelismo. Evita uma segunda dependência.
- **Alternativas**: `dagre` e `elkjs` existem no `node_modules` só como dependências indiretas do Mermaid, e o `elkjs` tem licença EPL-2.0. Depender delas sem declarar é frágil, e declará-las aumenta o problema do R10.

## R3. Rascunho e posições dos nós

- **Decisão**:
  - tabela nova `workflow_drafts`, com no máximo uma linha por workflow;
  - coluna nova `layout` (jsonb, anulável) em `workflow_versions`;
  - o rascunho guarda `spec` como JSON livre (pode estar incompleto, por exemplo com uma saída sem destino) e `layout`;
  - a publicação valida o spec com o schema estrito de sempre.
- **Por quê**: `workflowSpecSchema` é `.strict()` e o hash da versão é do spec. As posições ficam fora do spec, então não mudam o hash nem o run (FR-016). Um rascunho precisa aceitar desenhos inválidos; uma versão, não.
- **Concorrência**: cada gravação do rascunho manda `expectedRevision`. Revisão diferente gera `409 workflow_draft_conflict` com a revisão atual (FR-014). A publicação recebe `fromDraftRevision` opcional e, na mesma transação, apaga o rascunho dessa revisão (FR-015). Rascunho de outra revisão continua, e a publicação avisa.
- **Alternativas**: guardar rascunho no navegador perde o trabalho ao trocar de máquina e não avisa conflito; guardar posições dentro do spec quebra o `.strict()` e o hash.

## R4. Gatilhos no nó de gatilho

- **Decisão**: rotas `GET` e `PUT /api/workflows/{id}/triggers` no módulo de workflows.
  - Mantêm uma rotina por workflow, marcada como "rotina de gatilho do workflow" pelo alvo (`routine_workflow_targets`) mais um campo novo `managedByWorkflow` (booleano) nesse alvo.
  - Criam, atualizam e desligam os gatilhos `schedule`, `webhook` e `api` dessa rotina pelo `routineService`.
  - Tudo numa transação, com activity log.
- **Agente padrão**: rotina ativa exige agente padrão. O agente padrão da rotina gerenciada é o dono da primeira etapa da versão mais recente. A rota o atualiza a cada publicação que mudar esse dono. Sem versão que possa rodar, a rotina fica pausada e o nó mostra "suspenso" (US4, cenário 6).
- **Responsável**: o responsável da rotina é quem salvou os gatilhos (US4, cenário 2).
- **Por quê**: a sequência (rotina, alvo, gatilhos, agente) é do módulo de workflows, segundo `rules/module-boundaries.mdc`. Fazê-la no cliente com cinco chamadas deixaria estados pela metade. Não há motor de gatilho novo: disparo, idempotência e assinatura de webhook continuam sendo da rotina.
- **Seletor na rotina**: o formulário da rotina usa as rotas de alvo da spec 001 para qualquer rotina (FR-020). Rotinas gerenciadas mostram que são do workflow e mandam editar os gatilhos no nó.
- **Spike S1 (PR 3d)**: a rotina cria a tarefa já atribuída ao agente da primeira etapa, e o run faz handoff para o mesmo agente. Não há recusa explícita a handoff para o dono atual em `case-handoffs.ts`. Confirmar com teste de integração antes de depender disso. Plano B: a rotina gerenciada usa como agente padrão um agente de triagem escolhido no nó.

## R5. Validação no cliente

- **Decisão**: o editor converte o desenho em spec e roda `workflowSpecSchema.safeParse`, `validateWorkflowGraph` e `isExecutableWorkflowSpec`, de `@paperclipai/shared`, a cada mudança, com debounce curto. Os erros são mapeados para nós e ligações pelo `stepKey` e pelo outcome de cada problema.
- **Por quê**: são as mesmas funções do servidor, então SC-002 vale por construção.
- **Checagens que dependem do banco** (dono arquivado, papel inexistente): ficam com o servidor. A UI marca o dono como indisponível quando ele não está nas listas de agentes e membros que já carrega.

## R6. Resolvedor de decisões e `requiredInputIds`

- **Decisão**: uma função pura `unmetRequiredInputs(decision, optionId, values)` em `ui/src/lib/decision-inputs.ts`. Ela soma os campos com `required` aos de `option.requiredInputIds`. `DecisionResolver` (`CompactDecision`) e `DecisionCard` passam a usá-la no lugar do `requiredUnmet` global. O campo obrigatório para a opção escolhida mostra "Obrigatório para esta opção".
- **Contrato**: o tipo `DecisionOption` da UI ganha `requiredInputIds` (já existe em `packages/shared`).
- **Por quê**: corrige a lacuna que a spec 002 deixou (SC-005), num ponto só para os dois componentes.

## R7. Atualização das telas

- **Decisão**: um ramo `workflow` e `workflow_run` em `invalidateActivityQueries` (`LiveUpdatesProvider.tsx`). Ele invalida `queryKeys.workflows.*` e `queryKeys.workflowRuns.*` quando chega `activity.logged` com esses `entityType`.
- **Fontes**: os runs já gravam activity com `entityType` `workflow_run`, inclusive `workflow_run.gate_decided` quando um gate é decidido por qualquer canal. A publicação já grava com `entityType` `workflow`; rascunho e gatilhos passam a gravar com o mesmo tipo nesta fase.
- **Sem polling novo** (FR-029). A exceção que já existe na UI (diálogo de webhook) não se repete.

## R8. Pontos de extensão nas páginas grandes

- **`IssueDetail.tsx`** (9291 linhas): um único `<WorkflowRunStepPanel issueId=... />`, montado ao lado do `TaskDecisionRecord` (duas linhas). O painel busca o run ativo do case da tarefa e mostra o formulário, a etapa humana ou o link do run. Toda a lógica fica em `ui/src/components/workflow-runs/`.
- **`CaseDetail.tsx`**: ação "Iniciar workflow" no cabeçalho e seção "Runs".
- **`RoutineEditDialog.tsx`**: um campo "Workflow" com `InlineEntitySelector`.
- **`Sidebar.tsx`**, `Sidebar.production.tsx` e `CoordinatorSidebar.tsx`: item "Workflows" com a mesma condição de flag de Cases, mais `enableWorkflowVersions`.
- **`App.tsx`**: rotas `workflows`, `workflows/:workflowId`, `workflows/:workflowId/:section` e `workflow-runs/:runId`, com os redirects sem prefixo e um `WorkflowsExperimentalGate` no padrão de `CasesExperimentalGate`.

## R9. Leitura de runs na UI

- **Decisão**: a página do run usa `GET /api/workflow-runs/{id}`, que já devolve etapas e eventos.
- **Acréscimos na API**:
  - **Run e case**: `GET /api/companies/{companyId}/workflow-runs` já aceita `caseId`; a página do case e o painel da tarefa usam esse filtro.
  - **Versão do run**: a leitura do run inclui `version` (número) e `versionLayout`, para desenhar o grafo da versão presa sem uma segunda chamada.
  - **Lista de workflows**: `GET /api/companies/{companyId}/workflows` já traz `latestVersionNumber`; ganha, por workflow, `activeRunCount` e `triggerKinds` (US8). Calculados por agregação numa consulta, sem consulta por linha.

## R10. Dependência nova e lockfile

- **Fato**: `doc/ci-workflows.md` proíbe commitar `pnpm-lock.yaml` em PRs. Só o workflow `refresh-lockfile` o regenera, depois de cada push no `master`. No fork, o Actions não roda nenhum workflow, então o lockfile nunca seria atualizado e `pnpm install --frozen-lockfile` falharia depois do merge.
- **Proposta ao dono do produto** (`AGENTS.md`: discordar e propor, não contornar): no fork, enquanto o Actions estiver desligado, commitar o `pnpm-lock.yaml` atualizado no PR que acrescenta `@xyflow/react`. Ao ligar o Actions, voltar à política original. Precisa de aprovação antes do PR 3b.

## R11. Celular

- **Decisão**: `useSidebar().isMobile` (corte em 768 px) põe o editor em modo leitura com aviso (FR-036). Página do run, formulário, etapa humana e gate usam as regras de mobile do `DESIGN.md`.

## R12. Desempenho do editor

- **Decisão**: seguir `rules/ui-render-cost.mdc`.
  - Índices `Map` por `stepKey` construídos uma vez por mudança de spec.
  - Nós e arestas derivados num `useMemo` com dependências estáveis.
  - Validação com debounce.
  - Um teste com 30 etapas (SC-006), com contador determinístico de chamadas à conversão, sem relógio.
