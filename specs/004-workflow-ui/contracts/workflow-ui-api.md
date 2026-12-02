# Contrato de API: acréscimos para a UI de workflows

Todas as rotas exigem `enableCases` e `enableWorkflowVersions` (com alguma desligada, `403`). Também checam acesso à empresa e permissão do ator, gravam activity log nas mutações e usam os erros HTTP de sempre (`rules/api-route-expectations.mdc`). Cada rota tem entrada no `openapi.ts` para os agentes a acharem por `search_api`.

## Rascunho

### `GET /api/workflows/{id}/draft`

- `200` `{ draft: WorkflowDraft | null }`.
- `WorkflowDraft = { workflowId, spec, layout, baseVersionId, revision, updatedByUserId, updatedByAgentId, updatedAt }`.

### `PUT /api/workflows/{id}/draft`

- Corpo: `{ spec: unknown, layout: WorkflowLayout, expectedRevision: number, baseVersionId?: uuid | null }`.
- `200` com o rascunho gravado.
- `409 workflow_draft_conflict`, com `details.currentRevision`, quando `expectedRevision` não é a revisão atual (`0` quando não há rascunho).
- `409 workflow_archived` quando o workflow está arquivado.
- `413` quando o spec passa de 256 KB; `422` com layout inválido.
- Não valida o grafo; rascunhos podem estar incompletos.

### `DELETE /api/workflows/{id}/draft`

- Corpo opcional: `{ expectedRevision }`.
- `204`; `409 workflow_draft_conflict` quando a revisão mudou.

## Publicação (rota existente, acréscimos)

### `POST /api/workflows/{id}/versions`

- Corpo: `{ spec, layout?: WorkflowLayout, fromDraftRevision?: number }`.
- Com `fromDraftRevision` igual à revisão atual, o rascunho é apagado na mesma transação.
- Com outra revisão, publica e devolve `draftKept: true`.
- Recusas iguais às da spec 001 (`422 invalid_workflow_graph` com `issues`).

### `GET /api/workflows/{id}/versions/{version}`

- Passa a incluir `layout` (ou `null`).

## Lista de workflows (rota existente, acréscimos)

### `GET /api/companies/{companyId}/workflows`

- `latestVersionNumber` já vem do workflow. Cada item ganha `activeRunCount` e `triggerKinds` (`("schedule" | "webhook" | "api")[]`).

## Gatilhos

### `GET /api/workflows/{id}/triggers`

```text
200 {
  routineId: uuid | null,
  state: "none" | "active" | "suspended",   // suspended: sem versão que possa rodar, ou workflow arquivado
  suspendedReason?: string,
  schedule: { enabled, cronExpression, timezone, triggerId } | null,
  webhook:  { enabled, publicUrl, signingMode, triggerId } | null,
  api:      { enabled, endpoint, triggerId } | null
}
```

### `PUT /api/workflows/{id}/triggers`

- Corpo (`signingMode` usa os modos que a rotina já aceita, `ROUTINE_TRIGGER_SIGNING_MODES`):

  ```text
  {
    schedule?: { enabled: boolean, cronExpression?: string, timezone?: string },
    webhook?:  { enabled: boolean, signingMode?: RoutineTriggerSigningMode, replayWindowSec?: number },
    api?:      { enabled: boolean }
  }
  ```

- **Rotina gerenciada**: cria ou atualiza a rotina gerenciada do workflow e os gatilhos dela, numa transação.
  - Agente padrão: o dono da primeira etapa da versão mais recente.
  - Responsável: o ator.
  - Sem versão que possa rodar, a rotina fica pausada e `state` é `suspended`.
- **Respostas**: `200` com o mesmo corpo do `GET`. `422` com cron inválido. `403` para quem não pode gerir rotinas da empresa.
- **Activity**: `workflow.triggers_updated`.
- **Ao publicar**: uma nova versão reavalia a rotina gerenciada (agente padrão, pausa ou retomada) na transação da publicação.

## Runs (rotas existentes, acréscimos)

### `GET /api/workflow-runs/{id}`

- Passa a incluir `version` (número) e `versionLayout` (ou `null`), além do spec da versão presa (`versionSpec`), para desenhar o grafo sem outra chamada.

### `GET /api/companies/{companyId}/workflow-runs`

- Já aceita `status` e `caseId`. Acrescenta `workflowId`.
- Cada item ganha `currentStepName`, `caseTitle` e `statusSince` (data da última mudança de estado).

### `POST /api/companies/{companyId}/workflow-runs`

- Aceita, no lugar de `caseId`, `newCase: { title: string }`.
- O run cria o case com esse título e entrega a tarefa ao agente da primeira etapa, pelo mesmo caminho da rotina (`startWorkflowRunFromRoutine`, generalizado).
- Com `caseId`, o comportamento não muda.

## Decisões (contrato existente)

`DecisionOption.requiredInputIds` já existe em `packages/shared`. A UI passa a ler esse campo (research R6). O servidor não muda.
