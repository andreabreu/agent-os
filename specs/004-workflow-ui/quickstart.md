# Quickstart: validar a UI de workflows

Pré-requisitos:
- specs 001 e 002 no `master`;
- instância isolada (`pnpm paperclipai worktree init --empty`) e `pnpm dev`;
- flags `enableCases` e `enableWorkflowVersions` ligadas;
- uma empresa com ao menos dois agentes num provedor real e uma pessoa membro.

Contratos em [contracts/](./contracts/); dados em [data-model.md](./data-model.md).

## PR 3a: base

1. Abrir a empresa com as flags ligadas. Esperado: "Workflows" na barra lateral. Desligar uma flag: o item some e `/:prefix/workflows` mostra que o recurso está desligado.
2. Abrir "Workflows" numa empresa vazia. Esperado: estado vazio com "Criar workflow".
3. Gravar um rascunho pela API com `expectedRevision` errado. Esperado: `409 workflow_draft_conflict`.
4. Na fila de decisões, escolher num gate "pedir mudanças" sem comentário. Esperado: confirmação bloqueada e campo marcado como obrigatório para a opção.

## PR 3b: editor

1. Criar "Publicação", arrastar três etapas (agente, gate, agente), escolher os donos e ligar as saídas. Esperado: problemas somem à medida que as ligações ficam completas.
2. Marcar a última etapa com efeito externo e tirar o gate. Esperado: problema `external_effect_without_gate` no nó.
3. Recarregar a página. Esperado: rascunho e posições como estavam.
4. Publicar. Esperado: versão 1, rascunho limpo, e o servidor aceita (nenhum problema novo).
5. Abrir a versão 1 em leitura e criar um rascunho a partir dela.
6. Simular com "pedir mudanças" e depois "aprovar". Esperado: percurso destacado no grafo e final "concluído". Nenhum case, decisão ou run criado.
7. Desenho com 30 etapas: arrastar e conectar sem atraso perceptível.

## PR 3c: runs

1. Na página do workflow, "Iniciar run" com case novo. Esperado: página do run com a primeira etapa ativa.
2. Deixar o agente concluir a pesquisa. Esperado: gate aberto na página do run e na fila; decidir "pedir mudanças" com comentário; a linha do tempo registra quem decidiu e o comentário.
3. Workflow com formulário: responder pela tarefa do case com uma obrigatória faltando (recusa por campo) e completo (run segue).
4. Cancelar um run. Esperado: run cancelado, tarefa intacta.
5. No celular: página do run, gate e formulário funcionam; editor só leitura.

## PR 3d: gatilhos

1. No nó de gatilho, ligar agendamento a cada minuto. Esperado: um run por disparo, com a pessoa que salvou como responsável.
2. Ligar webhook e chamar o endereço mostrado. Esperado: um run novo.
3. Arquivar o workflow. Esperado: nó mostra "suspenso" e nada dispara.
4. Na página da rotina gerenciada, ver o workflow como alvo e o aviso de que os gatilhos se editam no nó.

## Comandos

```sh
pnpm db:generate
node scripts/typecheck-low-memory.mjs
pnpm verify
```
