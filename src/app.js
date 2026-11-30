import {
  AssistenteProjeto,
  DistribuidorTarefas,
  IntegracaoGitHub,
  PlanejadorSprintIA,
  TodoStore,
} from "./store.js";

import {
  calcularIndicadores,
  calcularProgressoSprints,
  calcularTarefasBloqueadas,
  calcularDistribuicaoResponsaveis,
  calcularRiscos,
  calcularProdutividade,
} from "./dashboard.js";

const store = new TodoStore();
const dashboardSection = document.createElement("section");
dashboardSection.className = "dashboard";
dashboardSection.setAttribute("aria-label", "Dashboard de projetos");

const dashboardTitle = document.createElement("h2");
dashboardTitle.textContent = "Dashboard de Projetos";

const dashboardHeader = document.createElement("div");
dashboardHeader.className = "dashboard__header";
const dashboardUpdated = document.createElement("p");
dashboardUpdated.className = "dashboard__updated";
dashboardUpdated.textContent = "Dados atualizados com o projeto";
dashboardHeader.append(dashboardTitle, dashboardUpdated);

const dashboardContent = document.createElement("div");
dashboardContent.className = "dashboard-content";

dashboardSection.append(dashboardHeader, dashboardContent);

const planejadorSprints = new PlanejadorSprintIA(store);
const distribuidorTarefas = new DistribuidorTarefas(store);
const integracaoGitHub = new IntegracaoGitHub();
const assistenteProjeto = new AssistenteProjeto(store);
const planejamentoAtualPorSprint = new Map();
let distribuicaoAtualId = null;
const form = document.querySelector("#todo-form");
form.closest(".workbench").before(dashboardSection);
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

const distribuicaoSection = document.createElement("section");
distribuicaoSection.className = "task-distribution";
const distribuicaoHeading = document.createElement("h2");
distribuicaoHeading.textContent = "Distribuição de tarefas";

const integrantesForm = document.createElement("form");
integrantesForm.setAttribute("aria-label", "Cadastrar integrante");
const integranteLabel = document.createElement("label");
integranteLabel.textContent = "Integrante";
const integranteInput = document.createElement("input");
integranteInput.name = "integrante";
integranteInput.type = "text";
integranteInput.required = true;
integranteLabel.append(integranteInput);
const adicionarIntegrante = document.createElement("button");
adicionarIntegrante.type = "submit";
adicionarIntegrante.textContent = "Adicionar integrante";
integrantesForm.append(integranteLabel, adicionarIntegrante);

const integrantesList = document.createElement("ul");
integrantesList.setAttribute("aria-label", "Integrantes cadastrados");
const distribuicaoFeedback = document.createElement("p");
distribuicaoFeedback.setAttribute("role", "status");
const gerarDistribuicao = document.createElement("button");
gerarDistribuicao.type = "button";
gerarDistribuicao.textContent = "Gerar sugestões";
const distribuicaoResultado = document.createElement("section");
distribuicaoResultado.setAttribute(
  "aria-label",
  "Sugestões de distribuição",
);
distribuicaoSection.append(
  distribuicaoHeading,
  integrantesForm,
  integrantesList,
  gerarDistribuicao,
  distribuicaoFeedback,
  distribuicaoResultado,
);
sprintSection.after(distribuicaoSection);

const githubSection = document.createElement("section");
githubSection.className = "github-integration";
const githubHeading = document.createElement("h2");
githubHeading.textContent = "Integração com GitHub";
const githubAviso = document.createElement("p");
githubAviso.textContent =
  "Acesso somente a repositórios públicos. Não informe tokens de acesso. " +
  "Para vincular uma tarefa, use uma branch todolab/<id-da-tarefa>/<descricao>; " +
  "a sincronização é manual.";

const githubForm = document.createElement("form");
githubForm.setAttribute("aria-label", "Conectar repositório GitHub");
const githubRepoLabel = document.createElement("label");
githubRepoLabel.textContent = "Repositório (owner/repo)";
const githubRepoInput = document.createElement("input");
githubRepoInput.name = "repository";
githubRepoInput.type = "text";
githubRepoInput.placeholder = "owner/repo";
githubRepoInput.required = true;
githubRepoLabel.append(githubRepoInput);
const githubConnectButton = document.createElement("button");
githubConnectButton.type = "submit";
githubConnectButton.textContent = "Conectar repositório";
githubForm.append(githubRepoLabel, githubConnectButton);

const githubStatus = document.createElement("p");
githubStatus.setAttribute("role", "status");
const githubQueryButton = document.createElement("button");
githubQueryButton.type = "button";
githubQueryButton.textContent = "Consultar branches, commits e Pull Requests";
githubQueryButton.disabled = true;
const githubSyncButton = document.createElement("button");
githubSyncButton.type = "button";
githubSyncButton.textContent = "Sincronizar histórico nas tarefas";
githubSyncButton.disabled = true;
const githubResults = document.createElement("section");
githubResults.setAttribute("aria-label", "Informações do GitHub");
githubSection.append(
  githubHeading,
  githubAviso,
  githubForm,
  githubStatus,
  githubQueryButton,
  githubSyncButton,
  githubResults,
);
distribuicaoSection.after(githubSection);

const chatSection = document.createElement("section");
chatSection.className = "project-chat";
const chatHeading = document.createElement("h2");
chatHeading.textContent = "Chat do projeto";
const chatAviso = document.createElement("p");
chatAviso.textContent =
  "Respostas locais baseadas nas tarefas e Sprints cadastradas neste navegador. " +
  "Este protótipo não usa um provedor de IA e não implementa autenticação ou permissões.";
const chatHistorico = document.createElement("div");
chatHistorico.setAttribute("role", "log");
chatHistorico.setAttribute("aria-live", "polite");
chatHistorico.setAttribute("aria-relevant", "additions");
const chatForm = document.createElement("form");
chatForm.setAttribute("aria-label", "Perguntar ao chat do projeto");
const chatLabel = document.createElement("label");
chatLabel.htmlFor = "project-chat-input";
chatLabel.textContent = "Pergunte sobre tarefas, Sprints ou riscos";
const chatInput = document.createElement("input");
chatInput.id = "project-chat-input";
chatInput.name = "question";
chatInput.type = "text";
chatInput.autocomplete = "off";
chatInput.placeholder = "Ex.: Quais tarefas estão atrasadas?";
const chatSubmit = document.createElement("button");
chatSubmit.type = "submit";
chatSubmit.textContent = "Enviar";
chatForm.append(chatLabel, chatInput, chatSubmit);
chatSection.append(chatHeading, chatAviso, chatHistorico, chatForm);
githubSection.after(chatSection);

function adicionarMensagemChat(tipo, texto) {
  const mensagem = document.createElement("p");
  mensagem.className = `project-chat__message project-chat__message--${tipo}`;
  mensagem.textContent = texto;
  chatHistorico.append(mensagem);
}

function criarBotaoSprint(rotulo, aoClicar) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.textContent = rotulo;
  botao.addEventListener("click", aoClicar);
  return botao;
}

function renderSprints() {
  sprintList.replaceChildren();
  renderDashboard();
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

      const planejamentoForm = document.createElement("form");
      planejamentoForm.setAttribute(
        "aria-label",
        `Planejar ${sprint.nome}`,
      );
      const capacidadeLabel = document.createElement("label");
      capacidadeLabel.textContent = "Capacidade da equipe (horas)";
      const capacidadeInput = document.createElement("input");
      capacidadeInput.type = "number";
      capacidadeInput.min = "0.5";
      capacidadeInput.step = "0.5";
      capacidadeInput.required = true;
      capacidadeInput.value = "40";
      capacidadeLabel.append(capacidadeInput);
      const analisarBacklog = document.createElement("button");
      analisarBacklog.type = "submit";
      analisarBacklog.textContent = "Analisar backlog";
      planejamentoForm.append(capacidadeLabel, analisarBacklog);
      planejamentoForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        try {
          const planejamento = await planejadorSprints.analisarSprint(
            sprint.id,
            Number(capacidadeInput.value),
          );
          planejamentoAtualPorSprint.set(sprint.id, planejamento.id);
          sprintFeedback.textContent = planejamento.resumo;
          renderSprints();
        } catch (erro) {
          sprintFeedback.textContent =
            erro instanceof Error
              ? erro.message
              : "Não foi possível analisar o backlog.";
        }
      });
      artigo.append(planejamentoForm);

      const planejamentoId = planejamentoAtualPorSprint.get(sprint.id);
      const planejamento = planejamentoId
        ? planejadorSprints.obterPlanejamento(planejamentoId)
        : null;
      if (planejamento) {
        const resultadoPlanejamento = document.createElement("section");
        resultadoPlanejamento.setAttribute(
          "aria-label",
          "Recomendações do planejamento",
        );
        const resumoPlanejamento = document.createElement("p");
        resumoPlanejamento.textContent = planejamento.resumo;
        const estadoPlanejamento = document.createElement("p");
        estadoPlanejamento.textContent = `Estado da sugestão: ${planejamento.status}`;
        resultadoPlanejamento.append(resumoPlanejamento, estadoPlanejamento);
        if (planejamento.sobrecarga) {
          const alerta = document.createElement("p");
          alerta.setAttribute("role", "alert");
          alerta.textContent =
            "Sobrecarga possível: a estimativa das tarefas atuais ultrapassa a capacidade.";
          resultadoPlanejamento.append(alerta);
        }

        const sugestoes = document.createElement("ul");
        for (const sugestao of planejamento.tarefasSugeridas) {
          const item = document.createElement("li");
          item.textContent = `${sugestao.titulo} — ${sugestao.estimativaHoras}h (estimativa): ${sugestao.justificativa}`;
          sugestoes.append(item);
        }
        resultadoPlanejamento.append(sugestoes);
        if (planejamento.tarefasNaoSugeridas.length > 0) {
          const naoSugeridas = document.createElement("ul");
          for (const sugestao of planejamento.tarefasNaoSugeridas) {
            const item = document.createElement("li");
            item.textContent = `${sugestao.titulo}: ${sugestao.justificativa}`;
            naoSugeridas.append(item);
          }
          resultadoPlanejamento.append(naoSugeridas);
        }

        if (planejamento.status === "pendente") {
          resultadoPlanejamento.append(
            criarBotaoSprint("Aprovar sugestões", () => {
              try {
                planejadorSprints.aprovarPlanejamento(planejamento.id);
                sprintFeedback.textContent =
                  "Sugestões aprovadas e tarefas adicionadas à Sprint.";
                renderSprints();
              } catch (erro) {
                sprintFeedback.textContent =
                  erro instanceof Error
                    ? erro.message
                    : "Não foi possível aprovar as sugestões.";
              }
            }),
            criarBotaoSprint("Rejeitar sugestões", () => {
              try {
                planejadorSprints.rejeitarPlanejamento(planejamento.id);
                sprintFeedback.textContent = "Sugestões rejeitadas.";
                renderSprints();
              } catch (erro) {
                sprintFeedback.textContent =
                  erro instanceof Error
                    ? erro.message
                    : "Não foi possível rejeitar as sugestões.";
              }
            }),
          );
        }
        artigo.append(resultadoPlanejamento);
      }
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

function renderDistribuicao() {
  integrantesList.replaceChildren();
  renderDashboard();
  for (const integrante of distribuidorTarefas.listarIntegrantes()) {
    const item = document.createElement("li");
    item.textContent = integrante;
    integrantesList.append(item);
  }

  distribuicaoResultado.replaceChildren();
  const planejamento = distribuicaoAtualId
    ? distribuidorTarefas.obterPlanejamento(distribuicaoAtualId)
    : null;
  if (!planejamento) return;

  const resumo = document.createElement("p");
  resumo.textContent = planejamento.resumo;
  const estado = document.createElement("p");
  estado.textContent = `Estado da sugestão: ${planejamento.status}`;
  distribuicaoResultado.append(resumo, estado);

  const cargaHeading = document.createElement("h3");
  cargaHeading.textContent = "Carga estimada por integrante";
  const cargas = document.createElement("ul");
  for (const carga of planejamento.cargasEstimadas) {
    const item = document.createElement("li");
    item.textContent = `${carga.integrante}: ${carga.horas}h`;
    cargas.append(item);
  }
  distribuicaoResultado.append(cargaHeading, cargas);

  const sugestoes = document.createElement("ul");
  for (const sugestao of planejamento.tarefasSugeridas) {
    const item = document.createElement("li");
    const titulo = document.createElement("strong");
    titulo.textContent = sugestao.titulo;
    const justificativa = document.createElement("p");
    justificativa.textContent = `${sugestao.justificativa} (estimativa)`;
    item.append(titulo, justificativa);

    if (planejamento.status === "pendente") {
      const responsavelLabel = document.createElement("label");
      responsavelLabel.textContent = "Responsável sugerido";
      const responsavelSelect = document.createElement("select");
      responsavelSelect.setAttribute(
        "aria-label",
        `Responsável sugerido para ${sugestao.titulo}`,
      );
      for (const integrante of planejamento.integrantes) {
        const opcao = document.createElement("option");
        opcao.value = integrante;
        opcao.textContent = integrante;
        responsavelSelect.append(opcao);
      }
      responsavelSelect.value = sugestao.responsavel;
      responsavelSelect.addEventListener("change", () => {
        try {
          distribuidorTarefas.modificarSugestao(
            planejamento.id,
            sugestao.tarefaId,
            responsavelSelect.value,
          );
          renderDistribuicao();
        } catch (erro) {
          distribuicaoFeedback.textContent =
            erro instanceof Error
              ? erro.message
              : "Não foi possível modificar a sugestão.";
        }
      });
      responsavelLabel.append(responsavelSelect);
      item.append(responsavelLabel);
    }

    sugestoes.append(item);
  }
  distribuicaoResultado.append(sugestoes);

  if (planejamento.status === "pendente") {
    distribuicaoResultado.append(
      criarBotaoSprint("Aprovar distribuição", () => {
        try {
          const aprovado = distribuidorTarefas.aprovarSugestao(
            planejamento.id,
          );
          distribuicaoFeedback.textContent =
            `${aprovado.tarefasSugeridas.length} atribuição(ões) aprovada(s).`;
          render();
        } catch (erro) {
          distribuicaoFeedback.textContent =
            erro instanceof Error
              ? erro.message
              : "Não foi possível aprovar a distribuição.";
        }
      }),
      criarBotaoSprint("Rejeitar distribuição", () => {
        try {
          distribuidorTarefas.rejeitarSugestao(planejamento.id);
          distribuicaoFeedback.textContent = "Sugestões rejeitadas.";
          renderDistribuicao();
        } catch (erro) {
          distribuicaoFeedback.textContent =
            erro instanceof Error
              ? erro.message
              : "Não foi possível rejeitar as sugestões.";
        }
      }),
    );
  }
}

function renderGitHubCollection(titulo, itens, descrever) {
  const secao = document.createElement("section");
  const heading = document.createElement("h3");
  heading.textContent = titulo;
  const lista = document.createElement("ul");
  if (itens.length === 0) {
    const vazio = document.createElement("li");
    vazio.textContent = "Nenhum item encontrado.";
    lista.append(vazio);
  } else {
    for (const item of itens) {
      const linha = document.createElement("li");
      linha.textContent = descrever(item);
      lista.append(linha);
    }
  }
  secao.append(heading, lista);
  githubResults.append(secao);
}

function renderGitHubInfo(informacoes) {
  githubResults.replaceChildren();
  const repositorio = document.createElement("p");
  repositorio.textContent = `Repositório: ${informacoes.repositorio}`;
  githubResults.append(repositorio);
  renderGitHubCollection(
    "Branches (até 100)",
    informacoes.branches,
    (branch) => `${branch.nome} — ${branch.sha}`,
  );
  renderGitHubCollection(
    "Commits (até 100)",
    informacoes.commits,
    (commit) => `${commit.sha.slice(0, 7)} — ${commit.mensagem.split("\n")[0]}`,
  );
  renderGitHubCollection(
    "Pull Requests (até 100)",
    informacoes.pullRequests,
    (pullRequest) =>
      `#${pullRequest.numero} — ${pullRequest.titulo} (${pullRequest.estado})`,
  );
}

function renderGitHubLink(url, texto) {
  const item = document.createElement("li");
  let linkGitHub = false;
  if (typeof url === "string") {
    try {
      const destino = new URL(url);
      if (
        destino.protocol === "https:" &&
        destino.hostname === "github.com" &&
        !destino.username &&
        !destino.password
      ) {
        const link = document.createElement("a");
        link.href = destino.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = texto;
        item.append(link);
        linkGitHub = true;
      }
    } catch {
      linkGitHub = false;
    }
  }
  if (!linkGitHub) item.textContent = texto;
  return item;
}

function renderHistoricoGitHub(tarefa) {
  const historico = store.obterHistoricoGitHub(tarefa.id);
  const total =
    historico.branches.length +
    historico.commits.length +
    historico.pullRequests.length;
  const detalhes = document.createElement("details");
  const resumo = document.createElement("summary");
  resumo.textContent = `Histórico GitHub (${total})`;
  detalhes.append(resumo);

  const identificador = document.createElement("p");
  identificador.textContent =
    `ID da tarefa: ${tarefa.id}. Branch esperada: ` +
    `todolab/${tarefa.id}/descricao`;
  detalhes.append(identificador);

  const colecoes = [
    [
      "Branches",
      historico.branches,
      (branch) => `${branch.nome} — ${branch.sha}`,
    ],
    [
      "Commits",
      historico.commits,
      (commit) => `${commit.sha}: ${commit.mensagem}`,
    ],
    [
      "Pull Requests",
      historico.pullRequests,
      (pullRequest) =>
        `#${pullRequest.numero} — ${pullRequest.titulo} (${pullRequest.estado})`,
    ],
  ];
  for (const [titulo, eventos, descrever] of colecoes) {
    const heading = document.createElement("h4");
    heading.textContent = titulo;
    const lista = document.createElement("ul");
    for (const evento of eventos) {
      lista.append(renderGitHubLink(evento.url, descrever(evento)));
    }
    if (eventos.length === 0) {
      const vazio = document.createElement("li");
      vazio.textContent = "Nenhum registro.";
      lista.append(vazio);
    }
    detalhes.append(heading, lista);
  }
  return detalhes;
}

function renderDashboard() {
  const tarefas = store.listar();
  const indicadores = calcularIndicadores(tarefas);
  const sprints = calcularProgressoSprints(store);
  const produtividade = calcularProdutividade(tarefas);

  dashboardContent.replaceChildren();

  const cards = [
    ["Total de tarefas", indicadores.total],
    ["Concluídas", indicadores.concluidas],
    ["Em andamento", indicadores.andamento],
    ["Atrasadas", indicadores.atrasadas],
    ["Bloqueadas", calcularTarefasBloqueadas(store)],
    ["Taxa de conclusão", `${produtividade.taxaConclusao}%`],
  ];

  for (const [titulo, valor] of cards) {
    const card = document.createElement("article");
    card.className = "dashboard-card";
    const label = document.createElement("h3");
    label.textContent = titulo;
    const numero = document.createElement("strong");
    numero.textContent = String(valor);
    card.append(label, numero);
    dashboardContent.append(card);
  }

  const distribuicaoCard = document.createElement("article");
  distribuicaoCard.className = "dashboard-card";
  const distribuicaoTitulo = document.createElement("h3");
  distribuicaoTitulo.textContent = "Tarefas por responsável";
  distribuicaoCard.append(distribuicaoTitulo);
  const distribuicao = calcularDistribuicaoResponsaveis(tarefas);
  const entradasDistribuicao = Object.entries(distribuicao);
  if (entradasDistribuicao.length === 0) {
    const vazio = document.createElement("p");
    vazio.textContent = "Nenhuma tarefa cadastrada.";
    distribuicaoCard.append(vazio);
  } else {
    for (const [responsavel, quantidade] of entradasDistribuicao) {
      const linha = document.createElement("p");
      linha.textContent = `${responsavel}: ${quantidade}`;
      distribuicaoCard.append(linha);
    }
  }
  dashboardContent.append(distribuicaoCard);

  const riscosCard = document.createElement("article");
  riscosCard.className = "dashboard-card";
  const riscosTitulo = document.createElement("h3");
  riscosTitulo.textContent = "Riscos identificados pela IA";
  riscosCard.append(riscosTitulo);
  const riscos = calcularRiscos(store);
  if (riscos.length === 0) {
    const vazio = document.createElement("p");
    vazio.textContent = "Nenhum risco crítico identificado.";
    riscosCard.append(vazio);
  } else {
    for (const risco of riscos) {
      const linha = document.createElement("p");
      linha.textContent = `${risco.titulo}: ${risco.analise.nivelRisco}`;
      riscosCard.append(linha);
    }
  }
  dashboardContent.append(riscosCard);

  if (sprints.length === 0) {
    const sprintVazia = document.createElement("article");
    sprintVazia.className = "dashboard-card";
    const titulo = document.createElement("h3");
    titulo.textContent = "Progresso das Sprints";
    const vazio = document.createElement("p");
    vazio.textContent = "Nenhuma Sprint cadastrada.";
    sprintVazia.append(titulo, vazio);
    dashboardContent.append(sprintVazia);
  } else {
    for (const sprint of sprints) {
      const card = document.createElement("article");
      card.className = "dashboard-card";
      const titulo = document.createElement("h3");
      titulo.textContent = sprint.nome;
      const progresso = document.createElement("progress");
      progresso.max = 100;
      progresso.value = sprint.percentual;
      progresso.setAttribute(
        "aria-label",
        `Progresso de ${sprint.nome}: ${sprint.percentual}%`,
      );
      const percentual = document.createElement("span");
      percentual.textContent = `${sprint.percentual}%`;
      card.append(titulo, progresso, percentual);
      dashboardContent.append(card);
    }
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
          if (tarefaAtualizada) render();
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

    if (tarefa.responsavel) {
      const responsavel = document.createElement("span");
      responsavel.className = "todo__assignee";
      responsavel.textContent = `Responsável: ${tarefa.responsavel}`;
      meta.append(responsavel);
    }

    if (store.estaAtrasada(tarefa)) {
      const overdue = document.createElement("span");
      overdue.className = "todo__overdue";
      overdue.textContent = "Atrasada";
      meta.append(overdue);
    }

    const risco = store.analisarRiscoAtraso(tarefa);
    if (risco && (risco.alerta || !risco.dadosSuficientes)) {
      const avisoRisco = document.createElement("span");
      avisoRisco.className = `todo__risk todo__risk--${risco.nivelRisco}`;
      if (risco.alerta) avisoRisco.setAttribute("role", "alert");
      const nivelLegivel =
        risco.nivelRisco === "medio" ? "médio" : risco.nivelRisco;
      avisoRisco.textContent = risco.alerta
        ? `Risco ${nivelLegivel} (estimativa, não certeza): ${risco.fatores.join("; ")}.`
        : `Risco não avaliado: ${risco.fatores.join("; ")}`;
      meta.append(avisoRisco);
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

    item.append(checkbox, title, meta, renderHistoricoGitHub(tarefa), remove);
    list.append(item);
  }

  renderSprints();
  renderDistribuicao();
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

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const pergunta = chatInput.value;
  if (!pergunta.trim()) {
    adicionarMensagemChat("assistant", "Digite uma pergunta para começar.");
    chatInput.focus();
    return;
  }

  adicionarMensagemChat("user", pergunta.trim());
  chatSubmit.disabled = true;
  try {
    adicionarMensagemChat("assistant", assistenteProjeto.responder(pergunta));
    chatInput.value = "";
  } catch {
    adicionarMensagemChat(
      "assistant",
      "Não foi possível consultar os dados locais do projeto. Tente novamente.",
    );
  } finally {
    chatSubmit.disabled = false;
    chatInput.focus();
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

integrantesForm.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const integrante = distribuidorTarefas.adicionarIntegrante(
      integranteInput.value,
    );
    if (!integrante) {
      distribuicaoFeedback.textContent = "Informe o nome do integrante.";
      integranteInput.focus();
      return;
    }
    distribuicaoAtualId = null;
    distribuicaoFeedback.textContent = `Integrante "${integrante}" cadastrado.`;
    integrantesForm.reset();
    renderDistribuicao();
  } catch (erro) {
    distribuicaoFeedback.textContent =
      erro instanceof Error
        ? erro.message
        : "Não foi possível cadastrar o integrante.";
  }
});

gerarDistribuicao.addEventListener("click", async () => {
  try {
    const planejamento =
      await distribuidorTarefas.sugerirDistribuicao();
    distribuicaoAtualId = planejamento.id;
    distribuicaoFeedback.textContent = planejamento.resumo;
    renderDistribuicao();
  } catch (erro) {
    distribuicaoFeedback.textContent =
      erro instanceof Error
        ? erro.message
        : "Não foi possível gerar sugestões de distribuição.";
  }
});

githubForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  githubQueryButton.disabled = true;
  githubSyncButton.disabled = true;
  githubResults.replaceChildren();
  try {
    const repositorio = await integracaoGitHub.conectar(
      githubRepoInput.value,
    );
    githubStatus.textContent = `Conectado: ${repositorio.nome}.`;
    githubQueryButton.disabled = false;
    githubSyncButton.disabled = false;
  } catch (erro) {
    githubStatus.textContent =
      erro instanceof Error
        ? erro.message
        : "Não foi possível conectar ao GitHub.";
  }
});

githubQueryButton.addEventListener("click", async () => {
  githubQueryButton.disabled = true;
  githubStatus.textContent = "Consultando o GitHub...";
  try {
    const informacoes = await integracaoGitHub.consultarInformacoes();
    renderGitHubInfo(informacoes);
    githubStatus.textContent = "Consulta concluída.";
  } catch (erro) {
    githubStatus.textContent =
      erro instanceof Error
        ? erro.message
        : "Não foi possível consultar o GitHub.";
  } finally {
    githubQueryButton.disabled = !integracaoGitHub.repositorio;
  }
});

githubSyncButton.addEventListener("click", async () => {
  githubQueryButton.disabled = true;
  githubSyncButton.disabled = true;
  githubStatus.textContent = "Sincronizando histórico nas tarefas...";
  try {
    const resultado = await integracaoGitHub.sincronizarTarefas(store);
    githubStatus.textContent =
      `Sincronização concluída: ${resultado.novos} novos, ` +
      `${resultado.atualizados} atualizados e ` +
      `${resultado.duplicados} duplicados ignorados.`;
    render();
  } catch (erro) {
    githubStatus.textContent =
      erro instanceof Error
        ? erro.message
        : "Não foi possível sincronizar o histórico do GitHub.";
  } finally {
    githubQueryButton.disabled = !integracaoGitHub.repositorio;
    githubSyncButton.disabled = !integracaoGitHub.repositorio;
  }
});

render();
