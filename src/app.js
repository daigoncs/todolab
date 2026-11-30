import { TodoStore } from "./store.js";

const store = new TodoStore();
const form = document.querySelector("#todo-form");
const input = document.querySelector("#todo-input");
const priorityInput = document.querySelector("#todo-priority");
const deadlineInput = document.querySelector("#todo-deadline");
const formFeedback = document.querySelector("#form-feedback");
const toggleAll = document.querySelector("#toggle-all");
const clearCompleted = document.querySelector("#clear-completed");
const filters = document.querySelector("#todo-filters");
const list = document.querySelector("#todo-list");
const emptyState = document.querySelector("#empty-state");
const filtrosValidos = ["all", "active", "completed"];

function obterFiltroDaRota() {
  const filtro = window.location.hash.replace(/^#\/?/, "");
  return filtrosValidos.includes(filtro) ? filtro : "all";
}

let filtroAtual = obterFiltroDaRota();

const sprintSection = document.createElement("section");
sprintSection.className = "sprint-management";
const sprintHeading = document.createElement("h2");
sprintHeading.textContent = "Sprints";
sprintSection.append(sprintHeading);

const sprintForm = document.createElement("form");
sprintForm.className = "sprint-form";
sprintForm.setAttribute("aria-label", "Criar Sprint");

function criarCampoSprint(rotulo, nome, tipo) {
  const label = document.createElement("label");
  label.textContent = rotulo;
  const campo = document.createElement("input");
  campo.name = nome;
  campo.type = tipo;
  campo.required = true;
  label.append(campo);
  sprintForm.append(label);
  return campo;
}

const sprintNomeInput = criarCampoSprint("Nome", "nome", "text");
const sprintObjetivoInput = criarCampoSprint("Objetivo", "objetivo", "text");
const sprintInicioInput = criarCampoSprint("Início", "dataInicio", "date");
const sprintFimInput = criarCampoSprint("Término", "dataFim", "date");
const sprintSubmit = document.createElement("button");
sprintSubmit.type = "submit";
sprintSubmit.textContent = "Criar Sprint";
sprintForm.append(sprintSubmit);

const sprintFeedback = document.createElement("p");
sprintFeedback.setAttribute("role", "status");
const sprintList = document.createElement("div");
sprintList.className = "sprint-list";
sprintSection.append(sprintForm, sprintFeedback, sprintList);
form.after(sprintSection);

function criarBotaoSprint(rotulo, aoClicar) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.textContent = rotulo;
  botao.addEventListener("click", aoClicar);
  return botao;
}

function renderSprints() {
  sprintList.replaceChildren();
  for (const sprint of store.listarSprints()) {
    const artigo = document.createElement("article");
    artigo.className = "sprint";
    const titulo = document.createElement("h3");
    titulo.textContent = sprint.nome;
    const objetivo = document.createElement("p");
    objetivo.textContent = sprint.objetivo;
    const periodo = document.createElement("p");
    periodo.textContent = `${sprint.dataInicio} a ${sprint.dataFim} — ${sprint.status}`;
    artigo.append(titulo, objetivo, periodo);

    const progresso = store.calcularProgressoSprint(sprint.id);
    const barraProgresso = document.createElement("progress");
    barraProgresso.max = 100;
    barraProgresso.value = progresso.percentual;
    barraProgresso.setAttribute(
      "aria-label",
      `Progresso da Sprint ${sprint.nome}`,
    );
    const resumoProgresso = document.createElement("p");
    resumoProgresso.textContent = `${progresso.concluidas} de ${progresso.total} tarefas concluídas (${progresso.percentual}%)`;
    artigo.append(barraProgresso, resumoProgresso);

    if (sprint.status === "ativa") {
      artigo.append(
        criarBotaoSprint("Editar Sprint", () => {
          const edicao = document.createElement("form");
          const campos = {};
          for (const [nome, rotulo, tipo, valor] of [
            ["nome", "Nome", "text", sprint.nome],
            ["objetivo", "Objetivo", "text", sprint.objetivo],
            ["dataInicio", "Início", "date", sprint.dataInicio],
            ["dataFim", "Término", "date", sprint.dataFim],
          ]) {
            const label = document.createElement("label");
            label.textContent = rotulo;
            const campo = document.createElement("input");
            campo.name = nome;
            campo.type = tipo;
            campo.required = true;
            campo.value = valor;
            label.append(campo);
            edicao.append(label);
            campos[nome] = campo;
          }
          const salvarEdicao = document.createElement("button");
          salvarEdicao.type = "submit";
          salvarEdicao.textContent = "Salvar";
          edicao.append(salvarEdicao);
          edicao.addEventListener("submit", (event) => {
            event.preventDefault();
            const atualizada = store.editarSprint(sprint.id, {
              nome: campos.nome.value,
              objetivo: campos.objetivo.value,
              dataInicio: campos.dataInicio.value,
              dataFim: campos.dataFim.value,
            });
            sprintFeedback.textContent = atualizada
              ? "Sprint atualizada."
              : "Informe nome, objetivo e um período válido.";
            renderSprints();
          });
          artigo.append(edicao);
        }),
        criarBotaoSprint("Encerrar Sprint", () => {
          store.encerrarSprint(sprint.id);
          sprintFeedback.textContent = `Sprint "${sprint.nome}" encerrada e preservada no histórico.`;
          renderSprints();
        }),
      );

      const vinculoForm = document.createElement("form");
      vinculoForm.setAttribute("aria-label", `Adicionar tarefa à ${sprint.nome}`);
      const tarefaSelect = document.createElement("select");
      tarefaSelect.required = true;
      const instrucao = document.createElement("option");
      instrucao.value = "";
      instrucao.textContent = "Selecionar tarefa";
      tarefaSelect.append(instrucao);
      for (const tarefa of store.listar()) {
        if (sprint.tarefaIds.includes(tarefa.id)) continue;
        const opcao = document.createElement("option");
        opcao.value = tarefa.id;
        opcao.textContent = tarefa.titulo;
        tarefaSelect.append(opcao);
      }
      const vincular = document.createElement("button");
      vincular.type = "submit";
      vincular.textContent = "Adicionar tarefa";
      vinculoForm.append(tarefaSelect, vincular);
      vinculoForm.addEventListener("submit", (event) => {
        event.preventDefault();
        store.adicionarTarefaASprint(sprint.id, tarefaSelect.value);
        renderSprints();
      });
      artigo.append(vinculoForm);
    }

    const grupos = store.agruparTarefasPorStatus(sprint.id);
    const nomesStatus = {
      novo: "Novo",
      "em-progresso": "Em progresso",
      "em-revisao": "Em revisão",
      concluido: "Concluído",
    };
    for (const [status, tarefas] of Object.entries(grupos)) {
      const grupo = document.createElement("section");
      const subtitulo = document.createElement("h4");
      subtitulo.textContent = `${nomesStatus[status]} (${tarefas.length})`;
      const itens = document.createElement("ul");
      for (const tarefa of tarefas) {
        const item = document.createElement("li");
        item.textContent = tarefa.titulo;
        if (sprint.status === "ativa" && sprint.tarefaIds.includes(tarefa.id)) {
          item.append(
            criarBotaoSprint("Remover da Sprint", () => {
              store.removerTarefaDaSprint(sprint.id, tarefa.id);
              renderSprints();
            }),
          );
        }
        itens.append(item);
      }
      grupo.append(subtitulo, itens);
      artigo.append(grupo);
    }
    sprintList.append(artigo);
  }
}

function render() {
  const todasAsTarefas = store.listar();
  const tarefas = store.filtrar(filtroAtual);
  list.replaceChildren();
  emptyState.hidden = tarefas.length > 0;
  emptyState.textContent =
    todasAsTarefas.length === 0
      ? "Nenhuma tarefa ainda. Comece com um critério claro."
      : filtroAtual === "active"
        ? "Nenhuma tarefa ativa."
        : filtroAtual === "completed"
          ? "Nenhuma tarefa concluída."
          : "Nenhuma tarefa ainda. Comece com um critério claro.";
  toggleAll.checked =
    todasAsTarefas.length > 0 &&
    todasAsTarefas.every((tarefa) => tarefa.concluida);
  toggleAll.disabled = todasAsTarefas.length === 0;
  clearCompleted.disabled = !todasAsTarefas.some((tarefa) => tarefa.concluida);

  for (const link of filters.querySelectorAll("[data-filter]")) {
    if (link.dataset.filter === filtroAtual)
      link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  for (const tarefa of tarefas) {
    const item = document.createElement("li");
    item.className = `todo ${tarefa.concluida ? "todo--done" : ""}`;
    item.dataset.id = tarefa.id;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = tarefa.concluida;
    checkbox.setAttribute(
      "aria-label",
      `Marcar ${tarefa.titulo} como concluída`,
    );
    checkbox.addEventListener("change", () => {
      store.alternar(tarefa.id);
      render();
    });

    const title = document.createElement("span");
    title.textContent = tarefa.titulo;
    title.addEventListener("dblclick", () => {
      const editor = document.createElement("input");
      editor.type = "text";
      editor.className = "todo__edit";
      editor.value = tarefa.titulo;
      editor.setAttribute("aria-label", `Editar ${tarefa.titulo}`);
      let finalizada = false;

      const finalizar = (salvar) => {
        if (finalizada) return;
        finalizada = true;

        if (salvar) {
          const tarefaAtualizada = store.editar(tarefa.id, editor.value);
          title.textContent = tarefaAtualizada?.titulo ?? tarefa.titulo;
          checkbox.setAttribute(
            "aria-label",
            `Marcar ${title.textContent} como concluída`,
          );
          remove.setAttribute("aria-label", `Remover ${title.textContent}`);
        }

        item.replaceChild(title, editor);
      };

      editor.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          finalizar(true);
        } else if (event.key === "Escape") {
          event.preventDefault();
          finalizar(false);
        }
      });
      editor.addEventListener("blur", () => finalizar(true));
      item.replaceChild(editor, title);
      editor.focus();
      editor.select();
    });

    const meta = document.createElement("span");
    meta.className = "todo__meta";

    const priority = document.createElement("span");
    priority.className = `todo__priority todo__priority--${tarefa.prioridade}`;
    priority.textContent = tarefa.prioridade;
    meta.append(priority);

    if (tarefa.prazo) {
      const deadline = document.createElement("span");
      deadline.className = "todo__deadline";
      deadline.textContent = `Prazo: ${tarefa.prazo}`;
      meta.append(deadline);
    }

    if (store.estaAtrasada(tarefa)) {
      const overdue = document.createElement("span");
      overdue.className = "todo__overdue";
      overdue.textContent = "Atrasada";
      meta.append(overdue);
    }

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove";
    remove.textContent = "Remover";
    remove.setAttribute("aria-label", `Remover ${tarefa.titulo}`);
    remove.addEventListener("click", () => {
      store.remover(tarefa.id);
      render();
    });

    item.append(checkbox, title, meta, remove);
    list.append(item);
  }

  renderSprints();
}

toggleAll.addEventListener("change", () => {
  store.alternarTodas();
  render();
});

window.addEventListener("hashchange", () => {
  filtroAtual = obterFiltroDaRota();
  render();
});

clearCompleted.addEventListener("click", () => {
  store.limparConcluidas();
  render();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  formFeedback.textContent = "";
  formFeedback.className = "form-feedback";

  try {
    const tarefa = store.adicionar(
      input.value,
      priorityInput.value,
      deadlineInput.value,
    );
    if (!tarefa) {
      formFeedback.textContent = "Digite uma tarefa antes de adicionar.";
      formFeedback.classList.add("form-feedback--error");
      input.focus();
      return;
    }

    formFeedback.textContent = `Tarefa "${tarefa.titulo}" salva com sucesso.`;
    formFeedback.classList.add("form-feedback--success");
    input.value = "";
    priorityInput.value = "media";
    deadlineInput.value = "";
    input.focus();
    render();
  } catch {
    formFeedback.textContent =
      "Não foi possível salvar a tarefa. O texto continua no campo; tente novamente.";
    formFeedback.classList.add("form-feedback--error");
    input.focus();
  }
});

sprintForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const sprint = store.criarSprint(
    sprintNomeInput.value,
    sprintObjetivoInput.value,
    sprintInicioInput.value,
    sprintFimInput.value,
  );
  if (!sprint) {
    sprintFeedback.textContent =
      "Informe nome, objetivo e um período válido (término igual ou posterior ao início).";
    return;
  }

  sprintFeedback.textContent = `Sprint "${sprint.nome}" criada.`;
  sprintForm.reset();
  renderSprints();
});

render();
