# Criterios do dashboard

Issue: #67

## Calculo dos indicadores

- Total: quantidade de todas as tarefas armazenadas.
- Concluidas: tarefas com `concluida === true` ou `status === "concluido"`.
- Em andamento: tarefas nao concluidas com status `em-progresso` ou `em-revisao`.
- Atrasadas: tarefas nao concluidas com prazo valido no formato `AAAA-MM-DD` anterior a data local atual.
- Bloqueadas: tarefas nao concluidas que possuem pelo menos uma dependencia nao concluida.
- Produtividade: percentual calculado como tarefas concluidas dividido pelo total de tarefas, arredondado para o inteiro mais proximo.
- Sprint: percentual calculado como tarefas concluidas da Sprint dividido pelo total de tarefas da Sprint.
- Distribuicao por responsavel: quantidade de tarefas agrupada pelo nome informado; tarefas sem responsavel aparecem como `Nao atribuido`.
- Riscos: riscos exibidos pelo mecanismo existente de analise de atraso para tarefas pendentes, sem dados ficticios.

Os indicadores sao derivados do `TodoStore` ou das tarefas armazenadas a cada chamada de `render()`. Criacao, conclusao, alteracao, remocao, Sprint e sincronizacao atualizam a visualizacao.
