export function calcularIndicadores(tarefas = [], hoje = null) {
  const hojeISO =
    typeof hoje === "string"
      ? hoje
      : (() => {
          const agora = new Date();
          const ano = agora.getFullYear();
          const mes = String(agora.getMonth() + 1).padStart(2, "0");
          const dia = String(agora.getDate()).padStart(2, "0");
          return `${ano}-${mes}-${dia}`;
        })();

  return {
    total: tarefas.length,

    concluidas: tarefas.filter(
      (t) => t.status === "concluido" || t.concluida === true
    ).length,

    andamento: tarefas.filter(
      (t) =>
        t.concluida !== true &&
        t.status !== "concluido" &&
        ["em-progresso", "em-revisao"].includes(t.status),
    ).length,

    atrasadas: tarefas.filter(
      (t) =>
        t.prazo &&
        /^\d{4}-\d{2}-\d{2}$/.test(t.prazo) &&
        t.prazo < hojeISO &&
        t.status !== "concluido" &&
        t.concluida !== true
    ).length
  };
}

export function calcularProgressoSprints(store) {
  return store.listarSprints().map((sprint) => ({
    id: sprint.id,
    nome: sprint.nome,
    ...store.calcularProgressoSprint(sprint.id)
  }));
}
// Quantidade de tarefas bloqueadas
export function calcularTarefasBloqueadas(store) {
  return store.listar().filter(
    (tarefa) =>
      tarefa.status !== "concluido" &&
      !tarefa.concluida &&
      store.estaBloqueada(tarefa.id)
  ).length;
}

// Distribuição de tarefas por responsável
export function calcularDistribuicaoResponsaveis(tarefas = []) {
  const distribuicao = {};

  for (const tarefa of tarefas) {
    const responsavel =
      typeof tarefa.responsavel === "string" &&
      tarefa.responsavel.trim()
        ? tarefa.responsavel.trim()
        : "Não atribuído";

    distribuicao[responsavel] =
      (distribuicao[responsavel] ?? 0) + 1;
  }

  return distribuicao;
}

// Riscos identificados pelo mecanismo existente
export function calcularRiscos(store) {
  return store.listar()
    .filter((tarefa) =>
      tarefa.status !== "concluido" && !tarefa.concluida
    )
    .map((tarefa) => ({
      id: tarefa.id,
      titulo: tarefa.titulo,
      analise: store.analisarRiscoAtraso(tarefa.id)
    }))
    .filter((item) => item.analise?.alerta === true);
}
export function calcularProdutividade(tarefas = []) {
  const total = tarefas.length;

  const concluidas = tarefas.filter(
    (tarefa) =>
      tarefa.status === "concluido" ||
      tarefa.concluida === true
  ).length;

  return {
    total,
    concluidas,
    taxaConclusao:
      total === 0 ? 0 : Math.round((concluidas / total) * 100),
  };
}