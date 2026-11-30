const CHAVE = "todolab:tarefas";
const CHAVE_AUDITORIA = "todolab:auditoria";
const CHAVE_SPRINTS = "todolab:sprints";
const STATUS_VALIDOS = ["novo", "em-progresso", "em-revisao", "concluido"];
const PRIORIDADES_VALIDAS = ["baixa", "media", "média", "alta"];

function normalizarDataSprint(data) {
  if (typeof data !== "string") return null;
  const valor = data.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const [ano, mes, dia] = valor.split("-").map(Number);
  const dataValidada = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    dataValidada.getUTCFullYear() !== ano ||
    dataValidada.getUTCMonth() !== mes - 1 ||
    dataValidada.getUTCDate() !== dia
  ) {
    return null;
  }
  return valor;
}

function copiarTarefa(tarefa) {
  return { ...tarefa };
}

function normalizarPrioridade(prioridade) {
  if (typeof prioridade !== "string") return "média";
  const valor = prioridade.trim().toLowerCase();
  if (!PRIORIDADES_VALIDAS.includes(valor)) return "média";
  return valor === "media" ? "média" : valor;
}

function normalizarPrazo(prazo) {
  if (typeof prazo !== "string") return null;
  const valor = prazo.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const [ano, mes, dia] = valor.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    data.getUTCFullYear() !== ano ||
    data.getUTCMonth() !== mes - 1 ||
    data.getUTCDate() !== dia
  )
    return null;
  return valor;
}

function criarTarefa(titulo, prioridade = "média", prazo = null) {
  if (
    prioridade &&
    typeof prioridade === "object" &&
    !Array.isArray(prioridade)
  ) {
    prazo = prioridade.prazo ?? prioridade.deadline ?? null;
    prioridade = prioridade.prioridade ?? "média";
  }
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
    status: "novo",
    titulo,
    prioridade: normalizarPrioridade(prioridade),
    prazo: normalizarPrazo(prazo),
    concluida: false,
    criadaEm: new Date().toISOString(),
  };
}

function executarAlteracao(store, alterar) {
  const listaAnterior = store.tarefas;
  const tarefasAnteriores = store.tarefas.map((tarefa) => ({
    tarefa,
    valores: { ...tarefa },
  }));
  const eventosAnteriores = store.eventosAuditoria.map((evento) => ({
    ...evento,
    detalhes: { ...evento.detalhes },
  }));

  try {
    const resultado = alterar();
    store.salvar();
    return resultado;
  } catch (erro) {
    for (const { tarefa, valores } of tarefasAnteriores) {
      for (const chave of Object.keys(tarefa)) {
        if (!Object.prototype.hasOwnProperty.call(valores, chave)) {
          delete tarefa[chave];
        }
      }
      Object.assign(tarefa, valores);
    }
    store.tarefas = listaAnterior;
    listaAnterior.splice(
      0,
      listaAnterior.length,
      ...tarefasAnteriores.map(({ tarefa }) => tarefa),
    );
    store.eventosAuditoria = eventosAnteriores;
    store.salvar();
    store.salvarAuditoria();
    throw erro;
  }
}

export class ProvedorIA {
  constructor(opcoes = {}) {
    if (
      opcoes &&
      typeof opcoes === "object" &&
      typeof opcoes.listar === "function"
    ) {
      this.store = opcoes;
      this.apiKey = "";
      this.url = "";
      this.fetch = null;
      this.timeoutMs = 10000;
      return;
    }

    const ambiente = opcoes.ambiente ?? globalThis.process?.env;
    this.apiKey =
      typeof ambiente?.TODOLAB_AI_API_KEY === "string"
        ? ambiente.TODOLAB_AI_API_KEY.trim()
        : "";
    this.url =
      typeof opcoes.url === "string" && opcoes.url.trim()
        ? opcoes.url.trim()
        : "https://api.openai.com/v1/chat/completions";
    this.fetch = opcoes.fetch ?? globalThis.fetch;
    this.timeoutMs =
      Number.isInteger(opcoes.timeoutMs) && opcoes.timeoutMs > 0
        ? opcoes.timeoutMs
        : 10000;
  }

  async solicitar(pergunta) {
    if (typeof pergunta !== "string" || !pergunta.trim()) {
      throw new RangeError(
        "A solicitação para o provedor de IA não pode estar vazia.",
      );
    }
    if (!this.apiKey) {
      throw new Error("Chave da API de IA não configurada no ambiente.");
    }
    if (typeof this.fetch !== "function") {
      throw new Error("O provedor de IA não está disponível neste ambiente.");
    }

    const controlador =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    let temporizador = null;

    try {
      if (controlador) {
        temporizador = setTimeout(() => controlador.abort(), this.timeoutMs);
      }

      const resposta = await this.fetch(this.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: pergunta.trim() }],
        }),
        ...(controlador ? { signal: controlador.signal } : {}),
      });

      if (!resposta || typeof resposta.ok !== "boolean") {
        throw new Error("Resposta inválida do provedor de IA.");
      }
      if (!resposta.ok) {
        throw new Error(
          `O provedor de IA recusou a requisição (${resposta.status ?? "erro"}).`,
        );
      }

      const dados = await resposta.json();
      const texto = dados?.choices?.[0]?.message?.content;
      if (typeof texto !== "string" || !texto.trim()) {
        throw new Error("O provedor de IA retornou uma resposta vazia.");
      }
      return texto.trim();
    } catch (erro) {
      if (erro?.name === "AbortError") {
        throw new Error(
          "Tempo limite excedido na comunicação com o provedor de IA.",
        );
      }
      if (erro instanceof RangeError) throw erro;
      throw new Error(
        erro instanceof Error
          ? `Falha na comunicação com o provedor de IA: ${erro.message}`
          : "Falha na comunicação com o provedor de IA.",
      );
    } finally {
      if (temporizador !== null) clearTimeout(temporizador);
    }
  }

  resumirTarefa(tarefaId, resumo, autor = "usuario", origem = "usuario") {
    if (!this.store) return null;
    if (
      typeof tarefaId !== "string" ||
      tarefaId.length === 0 ||
      typeof resumo !== "string" ||
      !resumo.trim()
    )
      return null;
    const tarefa = this.store.tarefas.find((item) => item.id === tarefaId);
    if (!tarefa) return null;
    return this.store.registrarEvento(
      tarefaId,
      "resumir",
      { resumo: resumo.trim() },
      {
        autor:
          typeof autor === "string" && autor.trim() ? autor.trim() : "usuario",
        origem: origem === "ia" ? "ia" : "usuario",
      },
    );
  }
}

export class AssistenteIA {
  constructor(provedor) {
    if (!provedor || typeof provedor.solicitar !== "function") {
      throw new TypeError("Um provedor de IA válido é obrigatório.");
    }
    this.provedor = provedor;
  }

  static criarPrompt(solicitacao) {
    return [
      "Analise a solicitação e responda exclusivamente com JSON válido.",
      "Use exatamente estas propriedades: intencao, titulo, descricao, prazo, prioridade, dadosAusentes, ambiguidades.",
      "intencao deve ser criar_tarefa, editar_tarefa, listar_tarefas, atualizar_status ou desconhecida.",
      "prioridade deve ser baixa, media, alta ou null.",
      "prazo deve ser uma data YYYY-MM-DD ou null.",
      "dadosAusentes e ambiguidades devem ser arrays de strings.",
      "Não invente informações ausentes; use null ou um array vazio quando não houver dados.",
      `Solicitação: ${solicitacao}`,
    ].join("\n");
  }

  async interpretar(solicitacao) {
    if (typeof solicitacao !== "string" || !solicitacao.trim()) {
      throw new RangeError(
        "A solicitação em linguagem natural não pode estar vazia.",
      );
    }

    const resposta = await this.provedor.solicitar(
      AssistenteIA.criarPrompt(solicitacao.trim()),
    );
    if (typeof resposta !== "string") {
      throw new Error("Resposta inválida do assistente de IA.");
    }

    let objeto;
    try {
      objeto = JSON.parse(resposta);
    } catch {
      throw new Error(
        "Resposta incompatível com o formato estruturado esperado.",
      );
    }
    return this.validarInterpretacao(objeto);
  }

  validarInterpretacao(objeto) {
    if (!objeto || typeof objeto !== "object" || Array.isArray(objeto)) {
      throw new Error(
        "Resposta incompatível com o formato estruturado esperado.",
      );
    }

    const intencoes = [
      "criar_tarefa",
      "editar_tarefa",
      "listar_tarefas",
      "atualizar_status",
      "desconhecida",
    ];
    if (!intencoes.includes(objeto.intencao)) {
      throw new Error("Resposta incompatível: intenção inválida.");
    }

    const textoOuNulo = (valor) => {
      if (valor === null) return null;
      if (typeof valor !== "string" || !valor.trim()) return null;
      return valor.trim();
    };

    const prioridade =
      typeof objeto.prioridade === "string"
        ? objeto.prioridade.trim().toLowerCase()
        : null;
    if (
      prioridade !== null &&
      !["baixa", "media", "alta"].includes(prioridade)
    ) {
      throw new Error("Resposta incompatível: prioridade inválida.");
    }

    const prazo = textoOuNulo(objeto.prazo);
    if (prazo !== null && normalizarPrazo(prazo) === null) {
      throw new Error("Resposta incompatível: prazo inválido.");
    }
    if (
      !Array.isArray(objeto.dadosAusentes) ||
      !Array.isArray(objeto.ambiguidades)
    ) {
      throw new Error(
        "Resposta incompatível: dados ausentes ou ambiguidades inválidos.",
      );
    }

    const normalizarLista = (lista) =>
      lista
        .filter((item) => typeof item === "string" && item.trim())
        .map((item) => item.trim());

    return {
      intencao: objeto.intencao,
      titulo: textoOuNulo(objeto.titulo),
      descricao: textoOuNulo(objeto.descricao),
      prazo,
      prioridade,
      dadosAusentes: normalizarLista(objeto.dadosAusentes),
      ambiguidades: normalizarLista(objeto.ambiguidades),
    };
  }
}
export class IntegradorIA {
  constructor(store) {
    if (
      !store ||
      typeof store.adicionar !== "function" ||
      typeof store.editar !== "function"
    ) {
      throw new TypeError("Um TodoStore válido é obrigatório.");
    }
    this.store = store;
    this.operacaoPendente = null;
  }

  prepararCriacao(dados) {
    if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
      throw new RangeError(
        "Dados insuficientes para preparar a criação da tarefa.",
      );
    }
    if (typeof dados.titulo !== "string" || !dados.titulo.trim()) {
      throw new RangeError("O título é obrigatório para criar uma tarefa.");
    }

    this.operacaoPendente = {
      tipo: "criar",
      dados: {
        titulo: dados.titulo.trim(),
        prioridade: normalizarPrioridade(dados.prioridade),
        prazo: normalizarPrazo(dados.prazo),
      },
      confirmada: false,
    };
    return this.obterOperacaoPendente();
  }

  prepararEdicao(dados) {
    if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
      throw new RangeError(
        "Dados insuficientes para preparar a edição da tarefa.",
      );
    }
    if (typeof dados.tarefaId !== "string" || !dados.tarefaId.trim()) {
      throw new RangeError("A tarefa a ser editada deve ser identificada.");
    }

    const tarefa = this.store.tarefas.find(
      (item) => item.id === dados.tarefaId.trim(),
    );
    if (!tarefa) throw new RangeError("A tarefa informada não existe.");

    const temTitulo = typeof dados.titulo === "string" && dados.titulo.trim();
    const temPrioridade =
      typeof dados.prioridade === "string" && dados.prioridade.trim();
    const temPrazo = dados.prazo !== undefined;
    if (!temTitulo && !temPrioridade && !temPrazo) {
      throw new RangeError("Nenhuma alteração foi informada para a tarefa.");
    }

    const alteracoes = {};
    if (temTitulo) alteracoes.titulo = dados.titulo.trim();
    if (temPrioridade) {
      const prioridadeInformada = dados.prioridade.trim().toLowerCase();
      if (!PRIORIDADES_VALIDAS.includes(prioridadeInformada)) {
        throw new RangeError("Prioridade inválida para a edição da tarefa.");
      }
      alteracoes.prioridade = normalizarPrioridade(dados.prioridade);
    }
    if (temPrazo) {
      if (dados.prazo === null) {
        alteracoes.prazo = null;
      } else {
        const prazo = normalizarPrazo(dados.prazo);
        if (prazo === null)
          throw new RangeError("Prazo inválido para a edição da tarefa.");
        alteracoes.prazo = prazo;
      }
    }

    this.operacaoPendente = {
      tipo: "editar",
      tarefaId: tarefa.id,
      dados: {
        titulo: alteracoes.titulo ?? tarefa.titulo,
        prioridade: alteracoes.prioridade ?? tarefa.prioridade,
        prazo: Object.prototype.hasOwnProperty.call(alteracoes, "prazo")
          ? alteracoes.prazo
          : tarefa.prazo,
      },
      alteracoes,
      confirmada: false,
    };
    return this.obterOperacaoPendente();
  }

  obterOperacaoPendente() {
    if (!this.operacaoPendente) return null;
    return {
      ...this.operacaoPendente,
      dados: { ...this.operacaoPendente.dados },
      ...(this.operacaoPendente.alteracoes
        ? { alteracoes: { ...this.operacaoPendente.alteracoes } }
        : {}),
    };
  }

  confirmar() {
    if (!this.operacaoPendente) return null;

    if (this.operacaoPendente.tipo === "criar") {
      const { titulo, prioridade, prazo } = this.operacaoPendente.dados;
      const tarefa = this.store.adicionar(titulo, prioridade, prazo);
      this.operacaoPendente = null;
      return tarefa;
    }

    const tarefa = this.store.tarefas.find(
      (item) => item.id === this.operacaoPendente.tarefaId,
    );
    if (!tarefa) {
      this.operacaoPendente = null;
      throw new RangeError("A tarefa preparada não existe mais.");
    }

    if (
      Object.prototype.hasOwnProperty.call(
        this.operacaoPendente.alteracoes,
        "titulo",
      )
    ) {
      this.store.editar(tarefa.id, this.operacaoPendente.alteracoes.titulo);
    }

    if (
      Object.prototype.hasOwnProperty.call(
        this.operacaoPendente.alteracoes,
        "prioridade",
      ) ||
      Object.prototype.hasOwnProperty.call(
        this.operacaoPendente.alteracoes,
        "prazo",
      )
    ) {
      const atualizada = this.store.tarefas.find(
        (item) => item.id === tarefa.id,
      );
      if (
        Object.prototype.hasOwnProperty.call(
          this.operacaoPendente.alteracoes,
          "prioridade",
        )
      ) {
        atualizada.prioridade = this.operacaoPendente.alteracoes.prioridade;
      }
      if (
        Object.prototype.hasOwnProperty.call(
          this.operacaoPendente.alteracoes,
          "prazo",
        )
      ) {
        atualizada.prazo = this.operacaoPendente.alteracoes.prazo;
      }
      this.store.salvar();
    }

    const resultado = this.store.tarefas.find((item) => item.id === tarefa.id);
    this.operacaoPendente = null;
    return resultado;
  }

  cancelar() {
    this.operacaoPendente = null;
  }
}

export class TodoStore {
  constructor(armazenamento = globalThis.localStorage) {
    this.armazenamento = armazenamento;
    this.tarefas = this.carregar();
    this.sprints = this.carregarSprints();
    this.eventosAuditoria = this.carregarAuditoria();
    this.contextoAuditoria = {
      autor: "usuario",
      origem: "usuario",
    };
  }

  carregarSprints() {
    if (!this.armazenamento) return [];
    try {
      const bruto = this.armazenamento.getItem(CHAVE_SPRINTS);
      if (!bruto) return [];
      const sprints = JSON.parse(bruto);
      if (!Array.isArray(sprints)) return [];
      return sprints.every(
        (sprint) =>
          sprint &&
          typeof sprint === "object" &&
          !Array.isArray(sprint) &&
          typeof sprint.id === "string" &&
          sprint.id.length > 0 &&
          typeof sprint.nome === "string" &&
          sprint.nome.trim().length > 0 &&
          typeof sprint.objetivo === "string" &&
          sprint.objetivo.trim().length > 0 &&
          normalizarDataSprint(sprint.dataInicio) &&
          normalizarDataSprint(sprint.dataFim) &&
          sprint.dataFim >= sprint.dataInicio &&
          ["ativa", "encerrada"].includes(sprint.status) &&
          Array.isArray(sprint.tarefaIds) &&
          Array.isArray(sprint.tarefasHistoricas),
      )
        ? sprints.map((sprint) => ({
            ...sprint,
            nome: sprint.nome.trim(),
            objetivo: sprint.objetivo.trim(),
            tarefaIds: [
              ...new Set(
                sprint.tarefaIds.filter((tarefaId) => typeof tarefaId === "string"),
              ),
            ],
            tarefasHistoricas: sprint.tarefasHistoricas
              .filter(
                (tarefa) =>
                  tarefa &&
                  typeof tarefa === "object" &&
                  typeof tarefa.id === "string" &&
                  typeof tarefa.titulo === "string",
              )
              .map(copiarTarefa),
          }))
        : [];
    } catch {
      return [];
    }
  }

  salvarSprints() {
    if (!this.armazenamento) return true;
    try {
      this.armazenamento.setItem(
        CHAVE_SPRINTS,
        JSON.stringify(this.sprints),
      );
      return true;
    } catch {
      return false;
    }
  }

  listarSprints() {
    return this.sprints.map((sprint) => ({
      ...sprint,
      tarefaIds: [...sprint.tarefaIds],
      tarefasHistoricas: sprint.tarefasHistoricas.map(copiarTarefa),
    }));
  }

  criarSprint(nome, objetivo, dataInicio, dataFim) {
    if (
      typeof nome !== "string" ||
      typeof objetivo !== "string" ||
      !nome.trim() ||
      !objetivo.trim()
    ) {
      return null;
    }
    const inicio = normalizarDataSprint(dataInicio);
    const termino = normalizarDataSprint(dataFim);
    if (!inicio || !termino || termino < inicio) return null;

    const sprint = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      nome: nome.trim(),
      objetivo: objetivo.trim(),
      dataInicio: inicio,
      dataFim: termino,
      status: "ativa",
      criadaEm: new Date().toISOString(),
      encerradaEm: null,
      tarefaIds: [],
      tarefasHistoricas: [],
    };
    this.sprints.push(sprint);
    if (!this.salvarSprints()) {
      this.sprints.pop();
      throw new Error("Falha ao salvar Sprint.");
    }
    return sprint;
  }

  editarSprint(id, alteracoes) {
    const sprint = this.sprints.find((item) => item.id === id);
    if (
      !sprint ||
      sprint.status !== "ativa" ||
      !alteracoes ||
      typeof alteracoes !== "object" ||
      Array.isArray(alteracoes)
    ) {
      return null;
    }

    const nome =
      typeof alteracoes.nome === "string" ? alteracoes.nome.trim() : sprint.nome;
    const objetivo =
      typeof alteracoes.objetivo === "string"
        ? alteracoes.objetivo.trim()
        : sprint.objetivo;
    const dataInicio = normalizarDataSprint(
      alteracoes.dataInicio ?? sprint.dataInicio,
    );
    const dataFim = normalizarDataSprint(alteracoes.dataFim ?? sprint.dataFim);
    if (!nome || !objetivo || !dataInicio || !dataFim || dataFim < dataInicio) {
      return null;
    }

    const anteriores = {
      nome: sprint.nome,
      objetivo: sprint.objetivo,
      dataInicio: sprint.dataInicio,
      dataFim: sprint.dataFim,
    };
    Object.assign(sprint, { nome, objetivo, dataInicio, dataFim });
    if (!this.salvarSprints()) {
      Object.assign(sprint, anteriores);
      throw new Error("Falha ao salvar alterações da Sprint.");
    }
    return sprint;
  }

  encerrarSprint(id) {
    const sprint = this.sprints.find((item) => item.id === id);
    if (!sprint || sprint.status !== "ativa") return null;

    const tarefaIdsAnteriores = [...sprint.tarefaIds];
    const historicoAnterior = sprint.tarefasHistoricas;
    const statusAnterior = sprint.status;
    const encerradaEmAnterior = sprint.encerradaEm;
    sprint.tarefasHistoricas = sprint.tarefaIds
      .map(
        (tarefaId) =>
          this.tarefas.find((tarefa) => tarefa.id === tarefaId) ??
          sprint.tarefasHistoricas.find((tarefa) => tarefa.id === tarefaId),
      )
      .filter(Boolean)
      .map(copiarTarefa);
    sprint.tarefaIds = [];
    sprint.status = "encerrada";
    sprint.encerradaEm = new Date().toISOString();
    if (!this.salvarSprints()) {
      sprint.tarefaIds = tarefaIdsAnteriores;
      sprint.tarefasHistoricas = historicoAnterior;
      sprint.status = statusAnterior;
      sprint.encerradaEm = encerradaEmAnterior;
      throw new Error("Falha ao encerrar Sprint.");
    }
    return sprint;
  }

  adicionarTarefaASprint(sprintId, tarefaId) {
    const sprint = this.sprints.find((item) => item.id === sprintId);
    const tarefa = this.tarefas.find((item) => item.id === tarefaId);
    if (!sprint || sprint.status !== "ativa" || !tarefa) return null;
    if (sprint.tarefaIds.includes(tarefaId)) return sprint;

    sprint.tarefaIds.push(tarefaId);
    sprint.tarefasHistoricas.push(copiarTarefa(tarefa));
    if (!this.salvarSprints()) {
      sprint.tarefaIds.pop();
      sprint.tarefasHistoricas.pop();
      throw new Error("Falha ao vincular tarefa à Sprint.");
    }
    return sprint;
  }

  removerTarefaDaSprint(sprintId, tarefaId) {
    const sprint = this.sprints.find((item) => item.id === sprintId);
    if (!sprint || sprint.status !== "ativa") return null;
    const indice = sprint.tarefaIds.indexOf(tarefaId);
    if (indice === -1) return null;

    const [removida] = sprint.tarefaIds.splice(indice, 1);
    const indiceHistorico = sprint.tarefasHistoricas.findIndex(
      (tarefa) => tarefa.id === tarefaId,
    );
    const [snapshotRemovido] =
      indiceHistorico === -1
        ? []
        : sprint.tarefasHistoricas.splice(indiceHistorico, 1);
    if (!this.salvarSprints()) {
      sprint.tarefaIds.splice(indice, 0, removida);
      if (indiceHistorico !== -1) {
        sprint.tarefasHistoricas.splice(indiceHistorico, 0, snapshotRemovido);
      }
      throw new Error("Falha ao remover tarefa da Sprint.");
    }
    return sprint;
  }

  listarTarefasDaSprint(sprintId) {
    const sprint = this.sprints.find((item) => item.id === sprintId);
    if (!sprint) return null;
    const atuais = sprint.tarefaIds
      .map(
        (tarefaId) =>
          this.tarefas.find((tarefa) => tarefa.id === tarefaId) ??
          sprint.tarefasHistoricas.find((tarefa) => tarefa.id === tarefaId),
      )
      .filter(Boolean)
      .map(copiarTarefa);
    return sprint.status === "encerrada"
      ? sprint.tarefasHistoricas.map(copiarTarefa)
      : atuais;
  }

  agruparTarefasPorStatus(sprintId) {
    const tarefas = this.listarTarefasDaSprint(sprintId);
    if (!tarefas) return null;
    return Object.fromEntries(
      STATUS_VALIDOS.map((status) => [
        status,
        tarefas.filter((tarefa) => tarefa.status === status),
      ]),
    );
  }

  calcularProgressoSprint(sprintId) {
    const tarefas = this.listarTarefasDaSprint(sprintId);
    if (!tarefas) return null;
    const concluidas = tarefas.filter(
      (tarefa) => tarefa.status === "concluido" || tarefa.concluida === true,
    ).length;
    return {
      total: tarefas.length,
      concluidas,
      percentual:
        tarefas.length === 0 ? 0 : Math.round((concluidas / tarefas.length) * 100),
    };
  }

  carregar() {
    if (!this.armazenamento) return [];
    try {
      const bruto = this.armazenamento.getItem(CHAVE);
      if (!bruto) return [];
      const tarefas = JSON.parse(bruto);
      if (!Array.isArray(tarefas)) return [];
      const tarefasValidas = tarefas.every(
        (tarefa) =>
          tarefa &&
          typeof tarefa === "object" &&
          !Array.isArray(tarefa) &&
          typeof tarefa.id === "string" &&
          tarefa.id.length > 0 &&
          typeof tarefa.titulo === "string" &&
          tarefa.titulo.trim().length > 0 &&
          typeof tarefa.concluida === "boolean" &&
          typeof tarefa.criadaEm === "string" &&
          tarefa.criadaEm.length > 0,
      );
      return tarefasValidas
        ? tarefas.map((tarefa) => {
            const statusSalvo =
              typeof tarefa.status === "string" ? tarefa.status.trim() : "";
            return {
              ...tarefa,
              status: statusSalvo || "novo",
              prioridade: normalizarPrioridade(tarefa.prioridade),
              prazo: normalizarPrazo(tarefa.prazo),
              ...(tarefa.classificacao
                ? {
                    classificacao: normalizarClassificacao(
                      tarefa.classificacao,
                    ),
                  }
                : {}),
            };
          })
        : [];
    } catch {
      return [];
    }
  }

  salvar() {
    if (!this.armazenamento) return true;
    try {
      this.armazenamento.setItem(CHAVE, JSON.stringify(this.tarefas));
      return true;
    } catch {
      return false;
    }
  }

  listar() {
    return [...this.tarefas];
  }

  filtrar(filtro = "all") {
    if (filtro === "active")
      return this.tarefas.filter((tarefa) => !tarefa.concluida);
    if (filtro === "completed")
      return this.tarefas.filter((tarefa) => tarefa.concluida);
    return this.listar();
  }

  adicionar(titulo, prioridade = "média", prazo = null) {
    if (typeof titulo !== "string") return null;
    const tituloTratado = titulo.trim();
    if (!tituloTratado) return null;
    const tarefa = criarTarefa(tituloTratado, prioridade, prazo);
    this.tarefas.push(tarefa);
    try {
      if (!this.salvar()) throw new Error("Falha ao salvar tarefa.");
      this.registrarEvento(tarefa.id, "criar", {
        titulo: tarefa.titulo,
        prioridade: tarefa.prioridade,
        prazo: tarefa.prazo,
      });
    } catch (erro) {
      this.tarefas.pop();
      this.salvar();
      throw erro;
    }
    return tarefa;
  }

  editar(id, titulo) {
    if (typeof titulo !== "string") return null;
    const tituloTratado = titulo.trim();
    if (!tituloTratado) return null;
    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return null;
    if (tarefa.titulo === tituloTratado) return tarefa;
    const tituloAnterior = tarefa.titulo;
    return executarAlteracao(this, () => {
      tarefa.titulo = tituloTratado;
      this.registrarEvento(tarefa.id, "editar", {
        tituloAnterior,
        tituloNovo: tituloTratado,
      });
      return tarefa;
    });
  }

  atualizarStatus(id, status) {
    if (!STATUS_VALIDOS.includes(status)) {
      throw new RangeError(
        `Status inválido. Valores permitidos: ${STATUS_VALIDOS.join(", ")}.`,
      );
    }
    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return null;
    if (tarefa.status === status) return tarefa;
    const statusAnterior = tarefa.status;
    const eventosAnteriores = this.eventosAuditoria.map((evento) => ({
      ...evento,
      detalhes: { ...evento.detalhes },
    }));
    tarefa.status = status;
    try {
      if (!this.salvar()) throw new Error("Falha ao salvar status da tarefa.");
      this.registrarEvento(tarefa.id, "alterar_status", {
        statusAnterior,
        statusNovo: status,
      });
    } catch (erro) {
      tarefa.status = statusAnterior;
      this.eventosAuditoria = eventosAnteriores;
      this.salvar();
      this.salvarAuditoria();
      throw erro;
    }
    return tarefa;
  }

  alternar(id) {
    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return;
    executarAlteracao(this, () => {
      tarefa.concluida = !tarefa.concluida;
      this.registrarEvento(tarefa.id, "alterar_conclusao", {
        concluida: tarefa.concluida,
      });
    });
  }

  alternarTodas() {
    if (this.tarefas.length === 0) return;
    const marcarComoConcluidas = !this.tarefas.every(
      (tarefa) => tarefa.concluida,
    );
    executarAlteracao(this, () => {
      for (const tarefa of this.tarefas) {
        tarefa.concluida = marcarComoConcluidas;
        this.registrarEvento(tarefa.id, "alterar_conclusao", {
          concluida: marcarComoConcluidas,
          origemOperacao: "alternar_todas",
        });
      }
    });
  }

  limparConcluidas() {
    const tarefasPendentes = this.tarefas.filter((tarefa) => !tarefa.concluida);
    const removidas = this.tarefas.length - tarefasPendentes.length;
    if (removidas === 0) return 0;
    return executarAlteracao(this, () => {
      this.tarefas = tarefasPendentes;
      return removidas;
    });
  }

  remover(id) {
    const indice = this.tarefas.findIndex((tarefa) => tarefa.id === id);
    if (indice === -1) return;
    const tarefaRemovida = this.tarefas[indice];
    executarAlteracao(this, () => {
      this.registrarEvento(tarefaRemovida.id, "excluir", {
        titulo: tarefaRemovida.titulo,
        status: tarefaRemovida.status,
        prioridade: tarefaRemovida.prioridade,
        prazo: tarefaRemovida.prazo,
      });
      this.tarefas.splice(indice, 1);
    });
  }

  estaAtrasada(tarefaOuId, hoje) {
    const tarefa =
      typeof tarefaOuId === "string"
        ? this.tarefas.find((item) => item.id === tarefaOuId)
        : tarefaOuId;
    if (!tarefa || tarefa.concluida || !tarefa.prazo) return false;

    let hojeISO;
    if (typeof hoje === "string" && /^\d{4}-\d{2}-\d{2}$/.test(hoje)) {
      hojeISO = hoje;
    } else {
      const agora =
        hoje instanceof Date && !Number.isNaN(hoje.getTime())
          ? hoje
          : new Date();
      const ano = agora.getFullYear();
      const mes = String(agora.getMonth() + 1).padStart(2, "0");
      const dia = String(agora.getDate()).padStart(2, "0");
      hojeISO = `${ano}-${mes}-${dia}`;
    }
    return normalizarPrazo(tarefa.prazo) !== null && tarefa.prazo < hojeISO;
  }

  carregarAuditoria() {
    if (!this.armazenamento) return [];
    try {
      const bruto = this.armazenamento.getItem(CHAVE_AUDITORIA);
      if (!bruto) return [];
      return normalizarEventos(JSON.parse(bruto));
    } catch {
      return [];
    }
  }

  salvarAuditoria() {
    if (!this.armazenamento) return true;
    try {
      this.armazenamento.setItem(
        CHAVE_AUDITORIA,
        JSON.stringify(this.eventosAuditoria),
      );
      return true;
    } catch {
      return false;
    }
  }

  configurarAuditoria(autor = "usuario", origem = "usuario") {
    this.contextoAuditoria = {
      autor:
        typeof autor === "string" && autor.trim() ? autor.trim() : "usuario",
      origem: origem === "ia" ? "ia" : "usuario",
    };
  }

  registrarEvento(tarefaId, operacao, detalhes = {}, contexto = null) {
    if (
      typeof tarefaId !== "string" ||
      tarefaId.length === 0 ||
      typeof operacao !== "string" ||
      operacao.trim().length === 0
    )
      return null;

    const contextoAtual =
      contexto && typeof contexto === "object"
        ? contexto
        : this.contextoAuditoria;
    const evento = criarEventoAuditoria(
      tarefaId,
      operacao.trim(),
      contextoAtual.autor,
      contextoAtual.origem,
      detalhes,
    );
    this.eventosAuditoria.push(evento);
    if (!this.salvarAuditoria()) {
      this.eventosAuditoria.pop();
      throw new Error("Falha ao salvar registro de auditoria.");
    }
    return evento;
  }

  listarHistorico(tarefaId) {
    if (typeof tarefaId !== "string" || tarefaId.length === 0) return [];
    return normalizarEventos(
      this.eventosAuditoria.filter((evento) => evento.tarefaId === tarefaId),
    ).map((evento) => ({ ...evento, detalhes: { ...evento.detalhes } }));
  }

  obterClassificacao(tarefaOuId) {
    const tarefa =
      typeof tarefaOuId === "string"
        ? this.tarefas.find((item) => item.id === tarefaOuId)
        : tarefaOuId;
    if (!tarefa) return null;
    return normalizarClassificacao(tarefa.classificacao);
  }

  definirClassificacao(tarefaOuId, classificacao) {
    const tarefa =
      typeof tarefaOuId === "string"
        ? this.tarefas.find((item) => item.id === tarefaOuId)
        : tarefaOuId;
    if (!tarefa) return null;

    const normalizada = normalizarClassificacao(classificacao);
    if (!normalizada) throw new RangeError("Classificação inválida.");

    if (
      tarefa.classificacao?.origem === "manual" &&
      classificacao.origem !== "manual"
    ) {
      return {
        ...tarefa.classificacao,
        dependencias: [...(tarefa.classificacao.dependencias ?? [])],
      };
    }

    tarefa.classificacao = {
      ...normalizada,
      ...(Object.prototype.hasOwnProperty.call(classificacao, "aceita")
        ? { aceita: classificacao.aceita === true }
        : {}),
    };
    if (!this.salvar()) {
      tarefa.classificacao = null;
      throw new Error("Falha ao salvar classificação da tarefa.");
    }
    return {
      ...tarefa.classificacao,
      dependencias: [...(tarefa.classificacao.dependencias ?? [])],
    };
  }

  modificarClassificacao(tarefaOuId, alteracoes) {
    const atual = this.obterClassificacao(tarefaOuId) ?? {};
    return this.definirClassificacao(tarefaOuId, {
      ...atual,
      ...alteracoes,
      origem: "manual",
      aceita: true,
    });
  }

  carregar() {
    if (!this.armazenamento) return [];
    try {
      const bruto = this.armazenamento.getItem(CHAVE);
      if (!bruto) return [];
      const tarefas = JSON.parse(bruto);
      if (!Array.isArray(tarefas)) return [];
      const tarefasValidas = tarefas.every(
        (tarefa) =>
          tarefa &&
          typeof tarefa === "object" &&
          !Array.isArray(tarefa) &&
          typeof tarefa.id === "string" &&
          tarefa.id.length > 0 &&
          typeof tarefa.titulo === "string" &&
          tarefa.titulo.trim().length > 0 &&
          typeof tarefa.concluida === "boolean" &&
          typeof tarefa.criadaEm === "string" &&
          tarefa.criadaEm.length > 0,
      );
      return tarefasValidas
        ? tarefas.map((tarefa) => {
            const statusSalvo =
              typeof tarefa.status === "string" ? tarefa.status.trim() : "";
            return {
              ...tarefa,
              status: statusSalvo || "novo",
              prioridade: normalizarPrioridade(tarefa.prioridade),
              prazo: normalizarPrazo(tarefa.prazo),
              ...(tarefa.classificacao
                ? {
                    classificacao: normalizarClassificacao(
                      tarefa.classificacao,
                    ),
                  }
                : {}),
            };
          })
        : [];
    } catch {
      return [];
    }
  }

  salvar() {
    if (!this.armazenamento) return true;
    try {
      this.armazenamento.setItem(CHAVE, JSON.stringify(this.tarefas));
      return true;
    } catch {
      return false;
    }
  }

  listar() {
    return [...this.tarefas];
  }

  filtrar(filtro = "all") {
    if (filtro === "active")
      return this.tarefas.filter((tarefa) => !tarefa.concluida);
    if (filtro === "completed")
      return this.tarefas.filter((tarefa) => tarefa.concluida);
    return this.listar();
  }

  adicionar(titulo, prioridade = "média", prazo = null) {
    if (typeof titulo !== "string") return null;
    const tituloTratado = titulo.trim();
    if (!tituloTratado) return null;
    const tarefa = criarTarefa(tituloTratado, prioridade, prazo);
    this.tarefas.push(tarefa);
    try {
      if (!this.salvar()) throw new Error("Falha ao salvar tarefa.");
      this.registrarEvento(tarefa.id, "criar", {
        titulo: tarefa.titulo,
        prioridade: tarefa.prioridade,
        prazo: tarefa.prazo,
      });
    } catch (erro) {
      this.tarefas.pop();
      this.salvar();
      throw erro;
    }
    return tarefa;
  }

  editar(id, titulo) {
    if (typeof titulo !== "string") return null;
    const tituloTratado = titulo.trim();
    if (!tituloTratado) return null;
    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return null;
    if (tarefa.titulo === tituloTratado) return tarefa;
    const tituloAnterior = tarefa.titulo;
    return executarAlteracao(this, () => {
      tarefa.titulo = tituloTratado;
      this.registrarEvento(tarefa.id, "editar", {
        tituloAnterior,
        tituloNovo: tituloTratado,
      });
      return tarefa;
    });
  }

  atualizarStatus(id, status) {
    if (!STATUS_VALIDOS.includes(status)) {
      throw new RangeError(
        `Status inválido. Valores permitidos: ${STATUS_VALIDOS.join(", ")}.`,
      );
    }
    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return null;
    if (tarefa.status === status) return tarefa;
    const statusAnterior = tarefa.status;
    const eventosAnteriores = this.eventosAuditoria.map((evento) => ({
      ...evento,
      detalhes: { ...evento.detalhes },
    }));
    tarefa.status = status;
    try {
      if (!this.salvar()) throw new Error("Falha ao salvar status da tarefa.");
      this.registrarEvento(tarefa.id, "alterar_status", {
        statusAnterior,
        statusNovo: status,
      });
    } catch (erro) {
      tarefa.status = statusAnterior;
      this.eventosAuditoria = eventosAnteriores;
      this.salvar();
      this.salvarAuditoria();
      throw erro;
    }
    return tarefa;
  }

  alternar(id) {
    const tarefa = this.tarefas.find((item) => item.id === id);
    if (!tarefa) return;
    executarAlteracao(this, () => {
      tarefa.concluida = !tarefa.concluida;
      this.registrarEvento(tarefa.id, "alterar_conclusao", {
        concluida: tarefa.concluida,
      });
    });
  }

  alternarTodas() {
    if (this.tarefas.length === 0) return;
    const marcarComoConcluidas = !this.tarefas.every(
      (tarefa) => tarefa.concluida,
    );
    executarAlteracao(this, () => {
      for (const tarefa of this.tarefas) {
        tarefa.concluida = marcarComoConcluidas;
        this.registrarEvento(tarefa.id, "alterar_conclusao", {
          concluida: marcarComoConcluidas,
          origemOperacao: "alternar_todas",
        });
      }
    });
  }

  limparConcluidas() {
    const tarefasPendentes = this.tarefas.filter((tarefa) => !tarefa.concluida);
    const removidas = this.tarefas.length - tarefasPendentes.length;
    if (removidas === 0) return 0;
    return executarAlteracao(this, () => {
      this.tarefas = tarefasPendentes;
      return removidas;
    });
  }

  remover(id) {
    const indice = this.tarefas.findIndex((tarefa) => tarefa.id === id);
    if (indice === -1) return;
    const tarefaRemovida = this.tarefas[indice];
    executarAlteracao(this, () => {
      this.registrarEvento(tarefaRemovida.id, "excluir", {
        titulo: tarefaRemovida.titulo,
        status: tarefaRemovida.status,
        prioridade: tarefaRemovida.prioridade,
        prazo: tarefaRemovida.prazo,
      });
      this.tarefas.splice(indice, 1);
    });
  }

  estaAtrasada(tarefaOuId, hoje) {
    const tarefa =
      typeof tarefaOuId === "string"
        ? this.tarefas.find((item) => item.id === tarefaOuId)
        : tarefaOuId;
    if (!tarefa || tarefa.concluida || !tarefa.prazo) return false;

    let hojeISO;
    if (typeof hoje === "string" && /^\d{4}-\d{2}-\d{2}$/.test(hoje)) {
      hojeISO = hoje;
    } else {
      const agora =
        hoje instanceof Date && !Number.isNaN(hoje.getTime())
          ? hoje
          : new Date();
      const ano = agora.getFullYear();
      const mes = String(agora.getMonth() + 1).padStart(2, "0");
      const dia = String(agora.getDate()).padStart(2, "0");
      hojeISO = `${ano}-${mes}-${dia}`;
    }
    return normalizarPrazo(tarefa.prazo) !== null && tarefa.prazo < hojeISO;
  }

  carregarAuditoria() {
    if (!this.armazenamento) return [];
    try {
      const bruto = this.armazenamento.getItem(CHAVE_AUDITORIA);
      if (!bruto) return [];
      return normalizarEventos(JSON.parse(bruto));
    } catch {
      return [];
    }
  }

  salvarAuditoria() {
    if (!this.armazenamento) return true;
    try {
      this.armazenamento.setItem(
        CHAVE_AUDITORIA,
        JSON.stringify(this.eventosAuditoria),
      );
      return true;
    } catch {
      return false;
    }
  }

  configurarAuditoria(autor = "usuario", origem = "usuario") {
    this.contextoAuditoria = {
      autor:
        typeof autor === "string" && autor.trim() ? autor.trim() : "usuario",
      origem: origem === "ia" ? "ia" : "usuario",
    };
  }

  registrarEvento(tarefaId, operacao, detalhes = {}, contexto = null) {
    if (
      typeof tarefaId !== "string" ||
      tarefaId.length === 0 ||
      typeof operacao !== "string" ||
      operacao.trim().length === 0
    )
      return null;

    const contextoAtual =
      contexto && typeof contexto === "object"
        ? contexto
        : this.contextoAuditoria;
    const evento = criarEventoAuditoria(
      tarefaId,
      operacao.trim(),
      contextoAtual.autor,
      contextoAtual.origem,
      detalhes,
    );
    this.eventosAuditoria.push(evento);
    if (!this.salvarAuditoria()) {
      this.eventosAuditoria.pop();
      throw new Error("Falha ao salvar registro de auditoria.");
    }
    return evento;
  }

  listarHistorico(tarefaId) {
    if (typeof tarefaId !== "string" || tarefaId.length === 0) return [];
    return normalizarEventos(
      this.eventosAuditoria.filter((evento) => evento.tarefaId === tarefaId),
    ).map((evento) => ({ ...evento, detalhes: { ...evento.detalhes } }));
  }
}

function criarEventoAuditoria(
  tarefaId,
  operacao,
  autor = "usuario",
  origem = "usuario",
  detalhes = {},
) {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
    tarefaId,
    operacao,
    autor: typeof autor === "string" && autor.trim() ? autor.trim() : "usuario",
    origem: origem === "ia" ? "ia" : "usuario",
    dataHora: new Date().toISOString(),
    detalhes:
      detalhes && typeof detalhes === "object" && !Array.isArray(detalhes)
        ? { ...detalhes }
        : {},
  };
}

function normalizarEventos(eventos) {
  if (!Array.isArray(eventos)) return [];
  return eventos
    .filter(
      (evento) =>
        evento &&
        typeof evento === "object" &&
        typeof evento.id === "string" &&
        typeof evento.tarefaId === "string" &&
        typeof evento.operacao === "string" &&
        typeof evento.dataHora === "string",
    )
    .map((evento) => ({
      ...evento,
      autor:
        typeof evento.autor === "string" && evento.autor.trim()
          ? evento.autor.trim()
          : "usuario",
      origem: evento.origem === "ia" ? "ia" : "usuario",
      detalhes:
        evento.detalhes &&
        typeof evento.detalhes === "object" &&
        !Array.isArray(evento.detalhes)
          ? { ...evento.detalhes }
          : {},
    }))
    .sort((a, b) => a.dataHora.localeCompare(b.dataHora));
}

function normalizarClassificacao(classificacao) {
  if (
    !classificacao ||
    typeof classificacao !== "object" ||
    Array.isArray(classificacao)
  ) {
    return null;
  }

  const niveis = ["baixa", "media", "média", "alta"];
  const normalizarNivel = (valor) => {
    if (typeof valor !== "string") return null;
    const nivel = valor.trim().toLowerCase();
    if (!niveis.includes(nivel)) return null;
    return nivel === "media" ? "média" : nivel;
  };

  const prazoEstimado =
    typeof classificacao.prazoEstimado === "string"
      ? classificacao.prazoEstimado.trim()
      : null;
  const prazoValido =
    prazoEstimado === null || prazoEstimado.length === 0
      ? null
      : /^\d+(?:\.\d+)?\s*(?:dia|dias|semana|semanas|hora|horas)$/.test(
            prazoEstimado,
          )
        ? prazoEstimado
        : normalizarPrazo(prazoEstimado);

  const dependencias = Array.isArray(classificacao.dependencias)
    ? classificacao.dependencias
        .filter((item) => typeof item === "string" && item.trim())
        .map((item) => item.trim())
    : [];
  const dadosInsuficientes = Array.isArray(classificacao.dadosInsuficientes)
    ? classificacao.dadosInsuficientes
        .filter((item) => typeof item === "string" && item.trim())
        .map((item) => item.trim())
    : [];

  return {
    dificuldade: normalizarNivel(classificacao.dificuldade),
    urgencia: normalizarNivel(classificacao.urgencia),
    prioridade: normalizarNivel(classificacao.prioridade),
    prazoEstimado: prazoValido,
    complexidadeTecnica: normalizarNivel(classificacao.complexidadeTecnica),
    dependencias,
    dadosInsuficientes,
    estimadaPorIA: classificacao.estimadaPorIA === true,
    origem: classificacao.origem === "manual" ? "manual" : "ia",
  };
}
export class ClassificadorIA {
  constructor(store, provedor = null) {
    if (store && typeof store === "object" && typeof store.store === "object") {
      provedor = store.provedor ?? provedor;
      store = store.store;
    }
    if (!store || typeof store.listar !== "function") {
      throw new TypeError("Um TodoStore válido é obrigatório.");
    }
    this.store = store;
    this.provedor = provedor;
  }

  async analisar(tarefaOuId) {
    const tarefa =
      typeof tarefaOuId === "string"
        ? this.store.tarefas.find((item) => item.id === tarefaOuId)
        : tarefaOuId;
    if (!tarefa || typeof tarefa !== "object") {
      throw new RangeError("A tarefa a ser analisada não existe.");
    }

    const atual = this.store.obterClassificacao?.(tarefa.id);
    if (atual?.origem === "manual") return atual;

    let sugestao;
    if (this.provedor && typeof this.provedor.solicitar === "function") {
      const resposta = await this.provedor.solicitar(
        "Classifique a tarefa em JSON. Use dificuldade, urgencia, prioridade, prazoEstimado, " +
          "complexidadeTecnica, dependencias e dadosInsuficientes. Não invente dados. " +
          `Tarefa: ${JSON.stringify({ titulo: tarefa.titulo, descricao: tarefa.descricao ?? null, prazo: tarefa.prazo ?? null, prioridade: tarefa.prioridade })}`,
      );
      try {
        sugestao = JSON.parse(resposta);
      } catch {
        throw new Error(
          "Resposta incompatível com o formato de classificação.",
        );
      }
    } else {
      sugestao = this._gerarSugestaoLocal(tarefa);
    }

    return this.validarSugestao(sugestao);
  }

  async analisarTarefa(tarefaOuId) {
    return this.analisar(tarefaOuId);
  }

  async sugerirClassificacao(tarefaOuId) {
    return this.analisar(tarefaOuId);
  }

  _gerarSugestaoLocal(tarefa) {
    const texto = `${tarefa.titulo ?? ""} ${tarefa.descricao ?? ""}`.trim();
    if (!texto) {
      return {
        dificuldade: null,
        urgencia: null,
        prioridade: null,
        prazoEstimado: null,
        complexidadeTecnica: null,
        dependencias: [],
        dadosInsuficientes: ["titulo", "descricao"],
      };
    }

    const textoNormalizado = texto.toLowerCase();
    const dificuldade = /arquitetura|integração|banco|segurança|api/.test(
      textoNormalizado,
    )
      ? "alta"
      : /teste|documentação|interface|formulário/.test(textoNormalizado)
        ? "media"
        : "baixa";
    const urgencia = /urgente|crítico|hoje|imediato/.test(textoNormalizado)
      ? "alta"
      : /quando possível|planejado/.test(textoNormalizado)
        ? "baixa"
        : "media";

    return {
      dificuldade,
      urgencia,
      prioridade:
        tarefa.prioridade === "alta" || tarefa.prioridade === "baixa"
          ? tarefa.prioridade
          : "média",
      prazoEstimado: tarefa.prazo ?? null,
      complexidadeTecnica: dificuldade,
      dependencias: [],
      dadosInsuficientes: [],
      estimadaPorIA: tarefa.prazo != null,
    };
  }

  validarSugestao(sugestao) {
    if (!sugestao || typeof sugestao !== "object" || Array.isArray(sugestao)) {
      throw new Error("Resposta incompatível com o formato de classificação.");
    }

    const normalizada = normalizarClassificacao({ ...sugestao, origem: "ia" });
    if (!normalizada) {
      throw new Error("Resposta incompatível com o formato de classificação.");
    }

    const nulosPermitidos = sugestao.dadosInsuficientes?.length > 0;
    for (const campo of [
      "dificuldade",
      "urgencia",
      "prioridade",
      "complexidadeTecnica",
    ]) {
      if (normalizada[campo] === null && !nulosPermitidos) {
        throw new Error(`Classificação incompatível: ${campo} ausente.`);
      }
    }

    return normalizada;
  }

  aceitar(tarefaId, sugestao = null) {
    if (typeof tarefaId !== "string" || !tarefaId.trim()) {
      throw new RangeError(
        "A tarefa a ser classificada deve ser identificada.",
      );
    }
    const tarefa = this.store.tarefas.find((item) => item.id === tarefaId);
    if (!tarefa) throw new RangeError("A tarefa informada não existe.");

    const proposta = sugestao
      ? normalizarClassificacao({ ...sugestao, origem: "ia" })
      : this.store.obterClassificacao(tarefaId);
    if (!proposta) throw new RangeError("Não existe sugestão para aceitar.");

    return this.store.definirClassificacao(tarefaId, {
      ...proposta,
      origem: "ia",
      aceita: true,
    });
  }

  rejeitar(tarefaId) {
    if (typeof tarefaId !== "string" || !tarefaId.trim()) {
      throw new RangeError(
        "A tarefa a ser classificada deve ser identificada.",
      );
    }
    const tarefa = this.store.tarefas.find((item) => item.id === tarefaId);
    if (!tarefa) throw new RangeError("A tarefa informada não existe.");
    return this.store.definirClassificacao(tarefaId, {
      dificuldade: null,
      urgencia: null,
      prioridade: null,
      prazoEstimado: null,
      complexidadeTecnica: null,
      dependencias: [],
      dadosInsuficientes: ["Sugestão rejeitada pelo usuário"],
      estimadaPorIA: false,
      origem: "manual",
      aceita: false,
    });
  }

  modificar(tarefaId, alteracoes) {
    if (
      !alteracoes ||
      typeof alteracoes !== "object" ||
      Array.isArray(alteracoes)
    ) {
      throw new RangeError("As alterações manuais são obrigatórias.");
    }
    const atual = this.store.obterClassificacao(tarefaId) ?? {};
    const proposta = normalizarClassificacao({
      ...atual,
      ...alteracoes,
      origem: "manual",
      aceita: true,
    });
    if (!proposta)
      throw new RangeError("Não foi possível validar a classificação manual.");

    return this.store.definirClassificacao(tarefaId, proposta);
  }
}

export { ClassificadorIA as ClassificadorTarefas };
