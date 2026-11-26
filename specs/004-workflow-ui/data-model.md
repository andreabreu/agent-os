# Data Model: UI de workflows e runs

Só o que esta fase acrescenta. Workflows, versões, runs, etapas, eventos e alvos de rotina estão em `specs/001-workflow-versions-triggers/data-model.md` e `specs/002-workflow-runs-hitl/data-model.md`.

## `workflow_drafts` (tabela nova)

O rascunho em edição de um workflow. No máximo um por workflow.

| Campo | Tipo | Regras |
| --- | --- | --- |
| `id` | uuid | chave |
| `company_id` | uuid | obrigatório; empresa do workflow |
| `workflow_id` | uuid | obrigatório; único (índice único, criado com a tabela) |
| `spec` | jsonb | obrigatório; JSON livre, até 256 KB serializado; pode ser um desenho incompleto |
| `layout` | jsonb | obrigatório; ver "Layout" |
| `base_version_id` | uuid | anulável; versão de que o rascunho partiu |
| `revision` | integer | obrigatório; começa em 1 e sobe a cada gravação |
| `updated_by_user_id` | text | anulável |
| `updated_by_agent_id` | uuid | anulável |
| `created_at`, `updated_at` | timestamptz | obrigatórios |

**Transições**:
- Gravar com `expectedRevision` igual à atual faz `revision + 1`; com outro valor, `409 workflow_draft_conflict`.
- Gravar sem rascunho existente cria a linha com `revision = 1`, e `expectedRevision` precisa ser `0`.
- Publicar com `fromDraftRevision` igual à atual apaga a linha na mesma transação.
- Descartar apaga a linha.
- Arquivar o workflow mantém a linha, mas recusa gravações (`409 workflow_archived`).

## `workflow_versions.layout` (coluna nova)

`jsonb`, anulável. Posições dos nós da versão publicada. Fica fora do spec e do `spec_hash`, sem efeito no run. Versões anteriores ficam com `null`, e a UI as arruma automaticamente.

## Layout

```text
{
  layoutVersion: 1,
  nodes: { [nodeId]: { x: number, y: number } },   // nodeId: "trigger", "end" ou a chave da etapa
  viewport?: { x: number, y: number, zoom: number }
}
```

- Até 500 nós. Coordenadas finitas, entre −100 000 e 100 000.
- Chaves de etapa que não existem no spec são ignoradas na leitura e removidas na gravação seguinte.

## `routine_workflow_targets.managed_by_workflow` (coluna nova)

`boolean`, obrigatório, padrão `false`. `true` marca a rotina mantida pelas rotas de gatilhos do workflow (research R4). Há no máximo uma rotina gerenciada por workflow, garantido pela rota em transação com trava no workflow. Não há índice único parcial, porque a checagem de compatibilidade de migração recusa índice único em tabela existente.

## Vistas derivadas (sem tabela)

- **Gatilhos do workflow**: a rotina gerenciada e os gatilhos `schedule`, `webhook` e `api` dela. Inclui o estado: ativo, pausado ou suspenso por falta de versão que possa rodar.
- **Resumo da lista de workflows**: `latestVersionNumber`, `activeRunCount` e `triggerKinds`, por agregação.

## Activity log (novas ações)

| Ação | entityType | Quando |
| --- | --- | --- |
| `workflow.draft_saved` | `workflow` | cada gravação do rascunho, com a revisão; o volume fica limitado pelo autosave, que grava 3 segundos depois da última edição |
| `workflow.draft_discarded` | `workflow` | descartar |
| `workflow.triggers_updated` | `workflow` | salvar gatilhos, com o antes e o depois de cada tipo |
