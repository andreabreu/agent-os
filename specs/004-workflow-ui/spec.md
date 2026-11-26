# Feature Specification: UI de workflows e runs

**Feature Branch**: `feat/workflow-ui`
**Created**: 2026-11-26
**Status**: Draft
**Input**: Fase 3 de `doc/plans/2026-11-24-agent-workflows-hitl.md`: UI de workflows e runs no Agent OS. Só fork. Depende das specs 001 e 002, já no `master`.

## Contexto

As specs 001 e 002 entregaram workflows versionados, rotinas que iniciam workflows e runs com gates humanos, formulários, etapas humanas, lembretes e simulação. Tudo isso só existe pela API. A UI tem apenas o interruptor da flag. Quem não usa a API não consegue criar um workflow, iniciar um run nem acompanhá-lo.

Esta spec traz a interface completa: autoria visual, gatilhos, início de run, acompanhamento e as ações humanas dentro do run.

Decisões do dono do produto:

1. **Navegação**: item próprio "Workflows" na barra lateral da empresa, visível só com as flags `enableCases` e `enableWorkflowVersions` ligadas.
2. **Autoria visual**: editor de nós arrastáveis, do gatilho à última etapa, com validação de entradas e saídas enquanto a pessoa conecta. No plano, o editor visual era da fase 4; o dono do produto o antecipou para esta fase.
3. **Iniciar run**: na página do case e na página do workflow.
4. **Formulários e etapas humanas**: respondidos e concluídos na página do run e também na tarefa do case.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Desenhar e publicar um workflow (Priority: P1)

Uma gestora abre "Workflows", cria "Publicação" e desenha o fluxo arrastando nós: um gatilho, uma etapa de pesquisa com o agente Pesquisador, um gate de aprovação para o papel "owner" e uma etapa de publicação. Ela liga cada saída de cada etapa ao próximo nó ou ao fim. Enquanto liga, o editor aponta o que falta. Quando não há mais erros, ela publica a versão 1.

**Why this priority**: sem autoria na UI, ninguém fora da API cria workflows. Isso destrava todo o resto.

**Independent Test**: criar um workflow só pela UI, conectar três etapas, corrigir os erros apontados e publicar; conferir que a versão publicada é aceita pelo servidor e que um run pode começar nela.

**Acceptance Scenarios**:

1. **Given** as flags ligadas, **When** a pessoa abre a empresa, **Then** a barra lateral mostra "Workflows"; com qualquer flag desligada, o item não aparece e o endereço direto mostra que o recurso está desligado.
2. **Given** um workflow novo, **When** a pessoa abre o editor, **Then** o desenho começa com um nó de gatilho já presente e uma paleta com os quatro tipos de etapa (etapa de agente, gate de aprovação, etapa humana, formulário).
3. **Given** um nó de etapa, **When** a pessoa o seleciona, **Then** um painel lateral permite editar nome, tipo, dono, documentos de saída, entradas, limites, lembrete, outcomes que exigem comentário, perguntas do formulário e efeito externo, mostrando só os campos que valem para aquele tipo.
4. **Given** o campo de dono, **When** a pessoa o abre, **Then** ele oferece só agentes, pessoas ou papéis reais da empresa, conforme o tipo da etapa permite.
5. **Given** cada saída (outcome) de uma etapa, **When** a pessoa a arrasta até outra etapa ou até o nó de fim, **Then** a ligação é criada; ligações que o modelo não aceita (por exemplo, duas ligações na mesma saída) são impedidas.
6. **Given** um desenho com problemas (saída sem destino, etapa inalcançável, ciclo sem limite de rodadas, entrada que não vem de uma etapa anterior, efeito externo sem gate logo antes, etapa que esta fase não executa), **When** a pessoa edita, **Then** cada problema aparece no nó ou na ligação envolvida e numa lista de problemas, com as mesmas regras e mensagens que o servidor usa na publicação.
7. **Given** um desenho sem problemas, **When** a pessoa publica, **Then** uma nova versão imutável é criada, e a página mostra o número dela.
8. **Given** a publicação recusada pelo servidor (por exemplo, um agente arquivado no meio tempo), **When** a resposta volta, **Then** a pessoa vê o motivo junto do nó afetado, e o rascunho continua intacto.

---

### User Story 2 - Acompanhar um run e agir nele (Priority: P1)

Um run está no gate de aprovação. A gestora abre a página do run e vê o grafo da versão com a etapa atual destacada, o estado de cada etapa e a linha do tempo. Ela decide o gate ali mesmo, com comentário quando o outcome exige. Em outro run parado esperando uma pessoa, ela lê o motivo e retoma.

**Why this priority**: hoje acompanhar um run é ler JSON. Gates e escalonamentos precisam de uma pessoa, e ela precisa ver por quê.

**Independent Test**: com um run em andamento, abrir a página do run, decidir o gate, ver o run avançar e a linha do tempo registrar a decisão; cancelar outro run; retomar um run escalado.

**Acceptance Scenarios**:

1. **Given** um run, **When** a pessoa abre a página dele, **Then** vê o workflow, a versão, o case, o responsável, o estado e o motivo do estado, o grafo da versão com a etapa atual destacada e o estado e a tentativa de cada etapa visitada.
2. **Given** o mesmo run, **When** a pessoa lê a linha do tempo, **Then** vê, em ordem, o início, cada etapa iniciada e concluída, os gates abertos e decididos (com quem decidiu e o comentário), os lembretes, os escalonamentos com motivo, as pausas e o cancelamento.
3. **Given** um gate aberto, **When** a pessoa com autoridade abre a página do run ou a fila de decisões, **Then** pode decidir o gate em qualquer um dos dois lugares.
4. **Given** um outcome que exige comentário, **When** a pessoa o escolhe sem comentário, **Then** a confirmação fica bloqueada com o aviso do campo obrigatório, na página do run e na fila de decisões.
5. **Given** quem não tem autoridade sobre o gate, **When** abre a página, **Then** vê o gate em modo leitura, com quem pode decidir.
6. **Given** um run ativo, **When** o responsável ou a gestão o cancela e confirma, **Then** o run fica cancelado e a página mostra que a tarefa do case continua onde estava.
7. **Given** um run esperando uma pessoa, **When** quem pode retomar o retoma, **Then** a etapa aberta volta a andar; um run pausado por orçamento mostra o motivo e não oferece retomar.
8. **Given** a página aberta, **When** o run muda de estado, **Then** a página se atualiza pelo mesmo padrão de atualização que a UI já usa, sem recarregar à mão.

---

### User Story 3 - Iniciar um run (Priority: P1)

A partir de um case, a pessoa escolhe "Iniciar workflow" e o workflow. A partir de um workflow, ela escolhe um case existente ou cria um novo, só com o título. O run começa e a pessoa vai para a página dele.

**Why this priority**: sem iniciar pela UI, as duas histórias anteriores não se fecham.

**Independent Test**: iniciar um run pela página do case e outro pela página do workflow, criando um case novo; os dois abrem a página do run.

**Acceptance Scenarios**:

1. **Given** um case sem run ativo, **When** a pessoa escolhe "Iniciar workflow" e um workflow com versão publicada que pode rodar, **Then** o run começa na versão mais recente e a pessoa vai para a página do run.
2. **Given** a página de um workflow, **When** a pessoa escolhe "Iniciar run" e um case existente, ou cria um case novo informando o título, **Then** o run começa nesse case.
3. **Given** um case com run ativo, **When** a pessoa abre "Iniciar workflow", **Then** a ação aparece indisponível com um link para o run ativo.
4. **Given** uma versão que não pode rodar, **When** a pessoa tenta iniciar, **Then** vê os motivos do servidor e nada começa.
5. **Given** a página do case, **When** existe ou existiu um run nele, **Then** a página mostra o run atual e os anteriores, com links.

---

### User Story 4 - Configurar gatilhos no nó de gatilho (Priority: P2)

No nó de gatilho, a gestora liga "Agendamento" e escolhe toda segunda às 9h, e liga "Webhook". Ao salvar, os gatilhos passam a valer: cada disparo cria um case e um run na versão publicada mais recente.

**Why this priority**: disparo automático é parte do pedido ("do começo, qual trigger"), mas o manual já cobre o primeiro uso.

**Independent Test**: configurar um agendamento e um webhook no nó, disparar o webhook e ver um run novo; remover o gatilho e ver que deixa de disparar.

**Acceptance Scenarios**:

1. **Given** o nó de gatilho, **When** a pessoa o seleciona, **Then** vê "Manual" sempre ativo e pode ligar "Agendamento", "Webhook" e "API", com os campos de cada um.
2. **Given** um gatilho configurado e salvo, **When** o workflow tem uma versão que pode rodar, **Then** o gatilho passa a iniciar runs usando o mecanismo de rotinas que já existe, com a pessoa que configurou como responsável.
3. **Given** um webhook ou API configurado, **When** a pessoa abre o nó, **Then** vê o endereço e as instruções para chamar, como a página da rotina já mostra.
4. **Given** um gatilho desligado no nó, **When** a pessoa salva, **Then** ele para de disparar runs.
5. **Given** uma rotina criada pelo nó, **When** a pessoa abre a página de rotinas, **Then** a rotina aparece com o workflow como alvo; na página da rotina, um seletor de workflow permite escolher ou trocar o alvo de qualquer rotina.
6. **Given** um workflow arquivado, **When** um gatilho dispararia, **Then** nada começa, e o nó mostra que os gatilhos estão suspensos.

---

### User Story 5 - Responder formulários e concluir etapas humanas (Priority: P2)

O run chega a um formulário de briefing. A pessoa recebe a tarefa, abre a página do run ou a própria tarefa e encontra o formulário com as perguntas. Ela responde e o run segue. Numa etapa humana, ela faz o trabalho e escolhe o outcome para concluir.

**Why this priority**: hoje essas etapas só andam pela API. Sem isso, workflows com pessoas param.

**Independent Test**: levar um run a um formulário, responder pela tarefa e ver o documento salvo e o run seguir; levar outro a uma etapa humana e concluí-la pela página do run.

**Acceptance Scenarios**:

1. **Given** um formulário aberto, **When** a pessoa que pode respondê-lo abre a página do run ou a tarefa do case, **Then** vê o formulário com as perguntas, os tipos de resposta e as obrigatórias marcadas.
2. **Given** respostas incompletas ou inválidas, **When** a pessoa envia, **Then** cada campo com problema mostra o motivo, e nada é salvo.
3. **Given** respostas válidas, **When** a pessoa envia, **Then** o formulário vira o documento de saída da etapa, e o run segue.
4. **Given** uma etapa humana atribuída à pessoa, **When** ela abre a página do run ou a tarefa, **Then** vê os outcomes possíveis e conclui escolhendo um.
5. **Given** quem não pode responder ou concluir, **When** abre a página, **Then** vê a etapa em modo leitura, com quem é o responsável por ela.

---

### User Story 6 - Rascunhos e versões (Priority: P2)

A gestora começa a mudar o fluxo, fecha o navegador e volta no dia seguinte: o rascunho está lá, com os nós onde ela os deixou. Ela abre a versão 2 para comparar, lê em modo leitura e cria um rascunho a partir dela.

**Why this priority**: versões publicadas não mudam. Sem rascunho persistente, qualquer edição longa se perde.

**Independent Test**: editar, recarregar a página e encontrar o rascunho; publicar; abrir uma versão antiga em leitura e criar um rascunho a partir dela.

**Acceptance Scenarios**:

1. **Given** edições no editor, **When** a pessoa recarrega a página ou volta outro dia, **Then** encontra o rascunho com o conteúdo e as posições dos nós como deixou.
2. **Given** um rascunho, **When** a pessoa publica, **Then** a versão nova guarda o desenho com as posições dos nós, e o editor passa a mostrar a versão nova sem rascunho pendente.
3. **Given** a lista de versões, **When** a pessoa abre uma versão, **Then** vê o desenho dela em modo leitura, com número, autor e data.
4. **Given** uma versão antiga, **When** a pessoa escolhe "Criar rascunho a partir desta", **Then** o rascunho passa a ter o conteúdo dela; se já havia rascunho com mudanças, a pessoa confirma antes de substituí-lo.
5. **Given** duas pessoas editando o mesmo rascunho, **When** a segunda salva depois da primeira, **Then** ela é avisada de que o rascunho mudou e escolhe recarregar, sem sobrescrever em silêncio.
6. **Given** uma versão publicada antes desta fase, sem posições de nós, **When** a pessoa a abre, **Then** o desenho é arrumado automaticamente da esquerda para a direita.

---

### User Story 7 - Simular no editor (Priority: P3)

Antes de publicar, a gestora escolhe "Simular", diz o que cada etapa responde (por exemplo, "pedir mudanças" e depois "aprovar") e vê o percurso desenhado no grafo, etapa por etapa, e como termina.

**Why this priority**: reduz erros de desenho antes de qualquer agente rodar, mas a validação ao conectar já pega a maior parte.

**Independent Test**: simular um rascunho com um ciclo e ver o percurso no grafo e o escalonamento no limite, sem nenhum case, decisão ou run criado.

**Acceptance Scenarios**:

1. **Given** um rascunho ou uma versão, **When** a pessoa abre "Simular", **Then** escolhe, para cada etapa, a sequência de outcomes; por padrão, o primeiro outcome de cada etapa.
2. **Given** a simulação feita, **When** o resultado volta, **Then** o percurso aparece destacado no grafo, com a ordem e a tentativa de cada visita, e o final (concluído ou escalonado, com o motivo).
3. **Given** um roteiro incompleto ou um outcome que a etapa não tem, **When** a pessoa simula, **Then** vê qual etapa falta ou qual outcome é inválido.

---

### User Story 8 - Encontrar workflows e runs (Priority: P3)

A pessoa abre "Workflows" e vê a lista com nome, última versão, gatilhos ligados e runs ativos. Na aba de runs, filtra por estado e acha o que espera uma pessoa.

**Why this priority**: navegação e descoberta; importantes com mais de alguns workflows, não no primeiro uso.

**Independent Test**: com vários workflows e runs, filtrar runs por "esperando uma pessoa" e abrir um.

**Acceptance Scenarios**:

1. **Given** workflows na empresa, **When** a pessoa abre "Workflows", **Then** vê cada um com nome, última versão, se está arquivado, gatilhos ligados e quantos runs estão ativos.
2. **Given** a lista de runs de um workflow ou da empresa, **When** a pessoa filtra por estado, **Then** vê só os runs nesse estado, com case, etapa atual, responsável e há quanto tempo estão nesse estado.
3. **Given** uma empresa sem workflows, **When** a pessoa abre "Workflows", **Then** vê um estado vazio que explica o que é um workflow e oferece criar o primeiro.

---

### Edge Cases

- Um agente, pessoa ou papel usado como dono deixa de existir ou de ser membro: o nó mostra o dono como indisponível e a publicação é impedida até trocar.
- O workflow é arquivado com rascunho pendente: o rascunho fica em leitura, e publicar e iniciar runs ficam indisponíveis.
- Um desenho grande (30 ou mais etapas) continua navegável, com zoom, ajuste à tela e minimapa.
- A pessoa apaga uma etapa que outras referenciam como entrada ou destino: as ligações somem e os problemas aparecem nas etapas afetadas.
- A pessoa renomeia a chave de uma etapa: ligações e entradas que apontavam para ela acompanham a mudança.
- A página do run é de uma versão antiga: o grafo mostrado é sempre o da versão em que o run está preso, não o do rascunho atual.
- Celular: o editor visual abre em modo leitura com aviso de que editar exige uma tela maior; páginas de run, formulários, etapas humanas e gates funcionam no celular.
- A flag é desligada com a página aberta: a próxima ação mostra que o recurso foi desligado, sem quebrar a página.
- O servidor recusa uma ação por falta de permissão ou conflito (gate já decidido, run já cancelado): a mensagem aparece junto da ação, e a página recarrega o estado atual.

## Requirements *(mandatory)*

### Functional Requirements

**Navegação e acesso**

- **FR-001**: A barra lateral da empresa DEVE mostrar "Workflows" só quando `enableCases` e `enableWorkflowVersions` estão ligadas.
- **FR-002**: Toda tela DEVE mostrar só dados da empresa selecionada, e quem não pode editar ou agir DEVE ver o mesmo conteúdo em modo leitura, com o motivo.
- **FR-003**: Todo erro de API DEVE aparecer junto da ação ou do elemento afetado, nunca ser ignorado.

**Editor visual**

- **FR-004**: O editor DEVE representar o workflow como nós arrastáveis: um nó de gatilho no início, um nó por etapa e um nó de fim, com cada outcome de etapa como uma saída que se liga a uma etapa ou ao fim.
- **FR-005**: O editor DEVE oferecer os quatro tipos de etapa que o motor executa (etapa de agente, gate de aprovação, etapa humana, formulário) e nenhum outro nesta fase.
- **FR-006**: Um painel lateral DEVE editar todos os campos da etapa definidos pelas specs 001 e 002, mostrando só os que valem para o tipo escolhido.
- **FR-007**: O dono de uma etapa DEVE ser escolhido entre agentes ativos, pessoas membros ou papéis da empresa, conforme o que o tipo da etapa aceita.
- **FR-008**: Entradas de uma etapa DEVEM ser escolhidas entre os documentos de saída de etapas que a antecedem em algum caminho.
- **FR-009**: O editor DEVE validar o desenho a cada mudança com as mesmas regras e mensagens que o servidor aplica na publicação, mostrando cada problema no nó ou na ligação e numa lista de problemas.
- **FR-010**: O editor DEVE impedir ligações que o modelo não aceita (mais de uma ligação na mesma saída, ligação partindo do fim, ligação chegando ao gatilho).
- **FR-011**: O editor DEVE oferecer zoom, ajuste à tela, minimapa, desfazer e refazer.
- **FR-012**: Publicar DEVE ficar indisponível enquanto houver problemas, e a recusa do servidor DEVE aparecer no elemento afetado, com o rascunho preservado.

**Rascunhos e versões**

- **FR-013**: Cada workflow DEVE ter no máximo um rascunho, salvo no servidor automaticamente durante a edição, com conteúdo e posições dos nós.
- **FR-014**: Salvar um rascunho que outra pessoa mudou desde a última leitura DEVE ser recusado com aviso, sem sobrescrever.
- **FR-015**: Publicar DEVE criar uma nova versão imutável com o conteúdo do rascunho e as posições dos nós, e limpar o rascunho.
- **FR-016**: As posições dos nós NÃO DEVEM mudar o comportamento do run; versões sem posições DEVEM ser arrumadas automaticamente na exibição.
- **FR-017**: A pessoa DEVE poder abrir qualquer versão em modo leitura e criar um rascunho a partir dela, confirmando antes de substituir um rascunho com mudanças.

**Gatilhos**

- **FR-018**: O nó de gatilho DEVE mostrar o início manual sempre disponível e permitir ligar e configurar agendamento, webhook e API.
- **FR-019**: Gatilhos configurados no nó DEVEM ser rotinas com o workflow como alvo, criadas, atualizadas e desligadas pelo nó, usando o mecanismo de rotinas existente.
- **FR-020**: O formulário da rotina DEVE ter um seletor de workflow para escolher, trocar ou remover o alvo.
- **FR-021**: Para webhook e API, o nó DEVE mostrar o endereço e as instruções de chamada.

**Iniciar e acompanhar runs**

- **FR-022**: A página do case DEVE permitir iniciar um run escolhendo um workflow, e mostrar o run ativo e os anteriores.
- **FR-023**: A página do workflow DEVE permitir iniciar um run num case existente ou num case novo criado com um título.
- **FR-024**: Iniciar DEVE ficar indisponível, com o motivo, quando o case já tem run ativo ou a versão não pode rodar.
- **FR-025**: A página do run DEVE mostrar o grafo da versão em que o run está preso, a etapa atual destacada, o estado e a tentativa de cada etapa, o responsável, o estado do run e o motivo.
- **FR-026**: A página do run DEVE mostrar a linha do tempo dos eventos do run com autor, data e detalhes (outcome, comentário, motivo).
- **FR-027**: A página do run DEVE oferecer cancelar e retomar só a quem pode, com confirmação para cancelar, e explicar por que um run pausado por orçamento não pode ser retomado.
- **FR-028**: As listas de runs (por workflow e da empresa) DEVEM filtrar por estado e mostrar case, etapa atual, responsável e tempo no estado atual.
- **FR-029**: Páginas de workflow e de run DEVEM se atualizar pelo padrão de atualização que a UI já usa, sem polling novo.

**Ações humanas**

- **FR-030**: Gates DEVEM poder ser decididos na página do run e na fila de decisões existente.
- **FR-031**: O resolvedor de decisões DEVE exigir os campos obrigatórios de cada opção (comentário obrigatório por outcome) antes de confirmar, em todo lugar onde é usado.
- **FR-032**: Formulários DEVEM ser respondidos na página do run e na tarefa do case, com validação por campo e os mesmos erros do servidor.
- **FR-033**: Etapas humanas DEVEM ser concluídas na página do run e na tarefa do case, escolhendo um outcome.

**Regras gerais**

- **FR-034**: As telas DEVEM seguir o `DESIGN.md` (tokens, rodapés de formulário, feedback contextual, regras de mobile).
- **FR-035**: Toda mudança de contrato (rascunho, posições dos nós) DEVE ser refletida em banco, contratos compartilhados, servidor e UI, com activity log nas mutações e escopo por empresa.
- **FR-036**: No celular, o editor visual DEVE abrir em modo leitura; as demais telas DEVEM funcionar.

### Key Entities *(include if feature involves data)*

- **Rascunho de workflow**: o conteúdo em edição de um workflow, com as posições dos nós, quem mudou por último e quando. No máximo um por workflow. Vira uma versão ao publicar.
- **Posições dos nós**: onde cada nó (gatilho, etapas, fim) fica no desenho. Guardadas no rascunho e na versão publicada, sem efeito no run.
- **Gatilho do workflow**: a vista, no nó de gatilho, das rotinas cujo alvo é o workflow. Não é uma entidade nova.
- Entidades existentes usadas sem mudar o significado: workflow, versão, run, etapa e evento do run, case, decisão, rotina e alvo de rotina, tarefa, agente, membro e papel da empresa.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Uma pessoa que nunca usou a API cria e publica um workflow de três etapas com um gate em menos de 10 minutos.
- **SC-002**: 100% dos desenhos que o editor aceita sem problemas são aceitos pelo servidor na publicação, e 100% dos recusados pelo servidor por regra de grafo já apareciam como problema no editor.
- **SC-003**: Uma pessoa encontra e decide um gate a partir da página do run em menos de 1 minuto.
- **SC-004**: Nenhuma edição de rascunho se perde ao recarregar a página ou fechar o navegador depois de 5 segundos sem editar.
- **SC-005**: Um "pedir mudanças" sem comentário não chega ao servidor por nenhum caminho da UI.
- **SC-006**: Um desenho com 30 etapas continua respondendo ao arrastar e conectar sem atraso perceptível num computador comum.
- **SC-007**: Com qualquer flag desligada, nenhuma tela ou item de navegação de workflows aparece.

## Assumptions

- Papéis da empresa são os papéis de membro que a empresa já tem (por exemplo, owner, admin, member); a lista vem da empresa, não é fixa na tela.
- "Arrumar automaticamente" usa uma disposição em camadas, da esquerda para a direita, a partir do gatilho.
- O autosave do rascunho acontece poucos segundos depois da última edição; não há botão de salvar rascunho.
- Gatilhos criados pelo nó usam o agente responsável pela rotina que a empresa já exige para rotinas; o nó pede esse agente quando ele é obrigatório.
- Um case novo criado ao iniciar um run começa com o título informado e é entregue ao agente da primeira etapa pelo próprio run.
- O editor é uma tela de computador; em telas pequenas, só leitura.
- O comportamento do motor (specs 001 e 002) não muda; esta spec só acrescenta rascunho e posições dos nós aos dados.

## Out of Scope

- Aprovar e receber lembretes pelo chat (spec 003, adiada).
- Paralelismo, roteador condicional, espera e junção.
- Templates no catálogo, exportar e importar workflows.
- Editar workflows por texto (YAML) na UI.
- Mudanças no motor de execução.
