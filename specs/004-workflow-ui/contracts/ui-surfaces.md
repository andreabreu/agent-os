# Contrato de UI: telas e pontos de extensão

Rotas relativas a `/:companyPrefix`. Todas ficam atrás do `WorkflowsExperimentalGate`, que exige `enableCases` e `enableWorkflowVersions`. Cada uma tem redirect sem prefixo no `App.tsx`.

| Rota | Tela | Histórias |
| --- | --- | --- |
| `workflows` | Lista de workflows; estado vazio com "Criar workflow" | US8, US1 |
| `workflows/:workflowId` | Página do workflow, aba "Editor" (padrão) | US1, US4, US6, US7 |
| `workflows/:workflowId/versions` | Versões; abrir em leitura; "Criar rascunho a partir desta" | US6 |
| `workflows/:workflowId/runs` | Runs do workflow com filtro por estado; "Iniciar run" | US3, US8 |
| `workflow-runs` | Runs da empresa com filtro por estado | US8 |
| `workflow-runs/:runId` | Página do run | US2, US5 |

## Página do workflow

- **Cabeçalho**: nome, última versão, estado (arquivado), ações "Publicar", "Simular" e "Iniciar run".
- **Editor**: canvas com o nó de gatilho, as etapas e o fim. Paleta com os quatro tipos de etapa. Lista de problemas recolhível. Painel lateral da etapa ou do gatilho selecionado.
- **Estado do rascunho**: "Rascunho salvo", "Salvando…" ou "Conflito: recarregar". Desfazer e refazer. Zoom, ajuste à tela e minimapa.
- **Celular**: o canvas fica só para leitura, com `InlineBanner` explicando que editar exige tela maior.

## Nós

| Nó | Conteúdo | Saídas |
| --- | --- | --- |
| Gatilho | "Manual" e os gatilhos ligados (ícones) | uma, para a primeira etapa (define `start`) |
| Etapa | nome, tipo, dono, marca de efeito externo, contagem de problemas | uma por outcome, com o rótulo do outcome |
| Fim | "Fim" | nenhuma |

## Painel da etapa (campos por tipo)

| Campo | Etapa de agente | Gate | Etapa humana | Formulário |
| --- | --- | --- | --- | --- |
| Nome, chave | sim | sim | sim | sim |
| Dono | agente | pessoa ou papel | pessoa | pessoa ou papel |
| Outcomes | sim | sim | sim | sim (o primeiro é o usado) |
| Documentos de saída | sim | — | sim | sim (o primeiro recebe as respostas) |
| Entradas | sim | sim | sim | sim |
| Limites (tentativas, rodadas, tempo) | tentativas | rodadas, tempo | — | tempo |
| Lembrete | — | sim | — | sim |
| Outcomes com comentário obrigatório | — | sim | — | — |
| Perguntas | — | — | — | sim |
| Efeito externo | sim | — | — | — |

Os rodapés de formulário seguem a seção "Form and wizard footers" do `DESIGN.md`.

## Página do run

- **Cabeçalho**: workflow, versão, case (link), responsável, estado e motivo, ações "Cancelar" e "Retomar".
- **Grafo**: o da versão presa, somente leitura, com a etapa atual destacada e o estado e a tentativa de cada etapa.
- **Painel da etapa atual**: gate com `DecisionResolver`; formulário; etapa humana com os outcomes; ou "com o agente X".
- **Linha do tempo**: eventos do run em ordem.

## Pontos de extensão em páginas existentes

| Arquivo | Mudança |
| --- | --- |
| `ui/src/App.tsx` | rotas e redirects acima |
| `ui/src/components/Sidebar.tsx`, `Sidebar.production.tsx`, `CoordinatorSidebar.tsx` | item "Workflows" |
| `ui/src/context/LiveUpdatesProvider.tsx` | ramo `workflow` e `workflow_run` em `invalidateActivityQueries` |
| `ui/src/pages/CaseDetail.tsx` | ação "Iniciar workflow" e seção "Runs" |
| `ui/src/pages/IssueDetail.tsx` | um `<WorkflowRunStepPanel>` ao lado do `TaskDecisionRecord` |
| `ui/src/components/routine-page/RoutineEditDialog.tsx` | campo "Workflow" |
| `ui/src/components/DecisionResolver.tsx`, `DecisionCard.tsx` | obrigatoriedade por opção, via `unmetRequiredInputs` |
