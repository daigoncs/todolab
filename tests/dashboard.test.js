import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calcularDistribuicaoResponsaveis,
  calcularIndicadores,
  calcularProdutividade,
  calcularProgressoSprints,
  calcularRiscos,
  calcularTarefasBloqueadas,
} from "../src/dashboard.js";

test("calcula indicadores reais por status e prazo", () => {
  const tarefas = [
    { id: "1", status: "concluido", concluida: true },
    { id: "2", status: "em-progresso", prazo: "2026-12-01" },
    { id: "3", status: "em-revisao", prazo: "2026-11-20" },
    { id: "4", status: "novo", concluida: false },
  ];

  assert.deepEqual(calcularIndicadores(tarefas, "2026-11-30"), {
    total: 4,
    concluidas: 1,
    andamento: 2,
    atrasadas: 1,
  });
});

test("não conta tarefas concluídas como atrasadas ou inválidas", () => {
  const tarefas = [
    { id: "1", status: "concluido", prazo: "2020-01-01" },
    { id: "2", concluida: true, prazo: "2020-01-01" },
    { id: "3", status: "novo", prazo: "2026-13-40" },
  ];

  assert.equal(
    calcularIndicadores(tarefas, "2026-11-30").atrasadas,
    0,
  );
});

test("calcula sprints, distribuição e produtividade", () => {
  const store = {
    listarSprints: () => [
      { id: "s1", nome: "Sprint 1" },
      { id: "s2", nome: "Sprint 2" },
    ],
    calcularProgressoSprint: (id) => (
      id === "s1"
        ? { total: 4, concluidas: 2, percentual: 50 }
        : { total: 0, concluidas: 0, percentual: 0 }
    ),
  };

  assert.deepEqual(calcularProgressoSprints(store), [
    { id: "s1", nome: "Sprint 1", total: 4, concluidas: 2, percentual: 50 },
    { id: "s2", nome: "Sprint 2", total: 0, concluidas: 0, percentual: 0 },
  ]);

  assert.deepEqual(
    calcularDistribuicaoResponsaveis([
      { responsavel: "Ana" },
      { responsavel: " Ana " },
      { responsavel: "" },
      {},
    ]),
    { Ana: 2, "Não atribuído": 2 },
  );

  assert.deepEqual(
    calcularProdutividade([
      { status: "concluido" },
      { concluida: true },
      { status: "novo" },
    ]),
    { total: 3, concluidas: 2, taxaConclusao: 67 },
  );
  assert.deepEqual(calcularProdutividade([]), {
    total: 0,
    concluidas: 0,
    taxaConclusao: 0,
  });
});

test("calcula bloqueadas e riscos usando o store real", () => {
  const tarefas = [
    { id: "1", titulo: "Tarefa bloqueada", status: "novo" },
    { id: "2", titulo: "Tarefa concluída", status: "concluido" },
  ];
  const store = {
    listar: () => tarefas,
    estaBloqueada: (id) => id === "1",
    analisarRiscoAtraso: (id) => (
      id === "1"
        ? { alerta: true, nivelRisco: "alto" }
        : { alerta: false, nivelRisco: "baixo" }
    ),
  };

  assert.equal(calcularTarefasBloqueadas(store), 1);
  assert.deepEqual(calcularRiscos(store), [
    {
      id: "1",
      titulo: "Tarefa bloqueada",
      analise: { alerta: true, nivelRisco: "alto" },
    },
  ]);
});
