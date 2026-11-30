// Testes do cálculo mensal (medição do cliente — PROJETO.md, seção 6).
// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularMes, limitesDoMes, somaServicos } from "../lib/diarias.ts";

const estadia = (entrada, saida, diarias) => ({ entrada, saida, diarias });
const v = (valor, desde) => ({ valor, desde });

// Valores das planilhas de medição do cliente (outubro/2026).
const SAIDA_0KM = { checklist: 35, lavagem: 50, combustivel: 35, abastecimento: 9.75, movimentacao: 11.25 }; // 141
const ENTRADA_SEMI = { checklistEntrada: 35, recebimento: 17.75 }; // 52,75
const SAIDA_SEMI = { checklistSaida: 35, movimentacao: 11.25 }; // 46,25
const zero = (ate) => ({ carencia: 3, saida: SAIDA_0KM, ate });
const semi = (ate) => ({ carencia: 3, entrada: ENTRADA_SEMI, saida: SAIDA_SEMI, ate });
const oito = (desde) => [v(8, desde)];
const dez = (desde) => [v(10, desde)];

test("limites do mês, virada do ano e fevereiro bissexto", () => {
  assert.deepEqual(limitesDoMes("2026-10"), { inicio: "2026-10-01", fim: "2026-10-31" });
  assert.deepEqual(limitesDoMes("2028-02"), { inicio: "2028-02-01", fim: "2028-02-29" });
  assert.deepEqual(limitesDoMes("2027-02"), { inicio: "2027-02-01", fim: "2027-02-28" });
});

test("soma de serviços", () => {
  assert.equal(somaServicos(SAIDA_0KM), 141);
  assert.equal(somaServicos(ENTRADA_SEMI, SAIDA_SEMI), 99);
  assert.equal(somaServicos(null, undefined), 0);
});

// ---------------------------------------------------------------------
// 0 KM
// ---------------------------------------------------------------------
test("0 KM: exemplo da planilha (13/08 a 19/08) = 6 diárias, carência 24, devido 24, total 165", () => {
  const r = calcularMes(estadia("2026-08-13", "2026-08-19", oito("2026-08-13")), "2026-08", zero());
  assert.deepEqual([r.qtdDiarias, r.carencia, r.descontoCarencia, r.valorDiarias, r.totalServicos, r.total], [6, 3, 24, 24, 141, 165]);
  assert.deepEqual([r.inicio, r.fim], ["2026-08-13", "2026-08-19"]);
});

test("0 KM: no pátio o mês inteiro paga o mês completo (31 em outubro, 30 em novembro)", () => {
  const e = estadia("2026-06-19", null, oito("2026-06-19"));
  const out = calcularMes(e, "2026-10", zero());
  assert.deepEqual([out.qtdDiarias, out.carencia, out.valorDiarias, out.servicosSaida, out.total], [31, 0, 248, null, 248]);
  assert.deepEqual([out.inicio, out.fim], ["2026-10-01", "2026-10-31"]);
  assert.equal(calcularMes(e, "2026-11", zero()).total, 240);
});

test("0 KM: entrou 22/10 e ficou = 10 diárias − 3 de carência = R$ 56", () => {
  const r = calcularMes(estadia("2026-10-22", null, oito("2026-10-22")), "2026-10", zero());
  assert.deepEqual([r.qtdDiarias, r.carencia, r.descontoCarencia, r.valorDiarias, r.total], [10, 3, 24, 56, 56]);
});

test("0 KM: vinha de agosto e saiu 16/10 = 15 diárias + R$ 141 (planilha: R$ 261)", () => {
  const r = calcularMes(estadia("2026-08-03", "2026-10-16", oito("2026-08-03")), "2026-10", zero());
  assert.deepEqual([r.qtdDiarias, r.carencia, r.valorDiarias, r.totalServicos, r.total], [15, 0, 120, 141, 261]);
});

test("0 KM: saiu no dia 1º = 0 diárias, mas paga os serviços (planilha: R$ 141)", () => {
  const e = estadia("2026-08-17", "2026-10-01", oito("2026-08-17"));
  assert.deepEqual([calcularMes(e, "2026-10", zero()).qtdDiarias, calcularMes(e, "2026-10", zero()).total], [0, 141]);
  const set = calcularMes(e, "2026-09", zero());
  assert.deepEqual([set.qtdDiarias, set.servicosSaida, set.total], [30, null, 240]);
});

test("0 KM: menos noites que a carência = só serviços, nunca negativo", () => {
  const r = calcularMes(estadia("2026-10-29", "2026-10-30", oito("2026-10-29")), "2026-10", zero());
  assert.deepEqual([r.qtdDiarias, r.carencia, r.valorDiarias, r.total], [1, 1, 0, 141]);
});

test("carência atravessa a virada do mês: entrou 31/10 → carência 31/10, 01/11 e 02/11", () => {
  const e = estadia("2026-10-31", null, oito("2026-10-31"));
  const out = calcularMes(e, "2026-10", zero());
  assert.deepEqual([out.qtdDiarias, out.carencia, out.valorDiarias], [1, 1, 0]);
  const nov = calcularMes(e, "2026-11", zero());
  assert.deepEqual([nov.qtdDiarias, nov.carencia, nov.valorDiarias], [30, 2, 224]);
  const dezembro = calcularMes(e, "2026-12", zero());
  assert.deepEqual([dezembro.carencia, dezembro.valorDiarias], [0, 248]);
});

test("0 KM: saiu no mês seguinte conta o mês todo e os serviços ficam para o mês da saída", () => {
  const e = estadia("2026-10-10", "2026-11-05", oito("2026-10-10"));
  const out = calcularMes(e, "2026-10", zero());
  assert.deepEqual([out.qtdDiarias, out.servicosSaida, out.fim], [22, null, "2026-10-31"]);
  const nov = calcularMes(e, "2026-11", zero());
  assert.deepEqual([nov.qtdDiarias, nov.carencia, nov.totalServicos, nov.total], [4, 0, 141, 173]);
});

test("fora do mês não aparece; previsão do mês atual conta até hoje", () => {
  assert.equal(calcularMes(estadia("2026-11-02", null, oito("2026-11-02")), "2026-10", zero()), null);
  assert.equal(calcularMes(estadia("2026-08-02", "2026-09-20", oito("2026-08-02")), "2026-10", zero()), null);
  const r = calcularMes(estadia("2026-11-01", null, oito("2026-11-01")), "2026-11", zero("2026-11-10"));
  assert.deepEqual([r.qtdDiarias, r.fim, r.valorDiarias], [10, "2026-11-10", 56]);
});

test("diária muda no meio do mês (vale dali para frente)", () => {
  const e = estadia("2026-09-01", "2026-10-11", [v(8, "2026-09-01"), v(10, "2026-10-06")]);
  const r = calcularMes(e, "2026-10", zero());
  // 01–05/10: 5 × 8 = 40; 06–10/10: 5 × 10 = 50
  assert.deepEqual([r.qtdDiarias, r.valorDiarias, r.diaria, r.total], [10, 90, 10, 231]);
});

test("centavos e noite sem diária definida", () => {
  assert.equal(calcularMes(estadia("2026-11-01", "2026-11-07", [v(33.33, "2026-11-01")]), "2026-11", { carencia: 3 }).total, 99.99);
  const r = calcularMes(estadia("2026-11-01", "2026-11-11", [v(40, "2026-11-08")]), "2026-11", { carencia: 3 });
  assert.equal(r.semValor, 4); // 04 a 07/11 sem valor
  assert.equal(r.valorDiarias, 120); // 08 a 10/11
});

// ---------------------------------------------------------------------
// Seminovos
// ---------------------------------------------------------------------
test("Seminovo: entrou 07/10 e ficou = 25 − 3 = 22 diárias + checklist de entrada + recebimento", () => {
  const r = calcularMes(estadia("2026-10-07", null, dez("2026-10-07")), "2026-10", semi());
  assert.deepEqual([r.qtdDiarias, r.carencia, r.valorDiarias, r.servicosSaida, r.totalServicos, r.total], [25, 3, 220, null, 52.75, 272.75]);
});

test("Seminovo: vinha de setembro e saiu 02/10 = 1 diária + checklist de saída + manobra (planilha: R$ 56,25)", () => {
  const r = calcularMes(estadia("2026-09-04", "2026-10-02", dez("2026-09-04")), "2026-10", semi());
  assert.deepEqual([r.qtdDiarias, r.carencia, r.valorDiarias, r.servicosEntrada, r.totalServicos, r.total], [1, 0, 10, null, 46.25, 56.25]);
});

test("Seminovo: entrou e saiu no mesmo mês paga entrada e saída (R$ 99 de serviços)", () => {
  const r = calcularMes(estadia("2026-10-01", "2026-10-13", dez("2026-10-01")), "2026-10", semi());
  assert.deepEqual([r.qtdDiarias, r.carencia, r.valorDiarias, r.totalServicos, r.total], [12, 3, 90, 99, 189]);
});

test("Seminovo: recebimento só no mês da entrada (não repete na virada do mês)", () => {
  const e = estadia("2026-10-31", "2026-11-20", dez("2026-10-31"));
  const out = calcularMes(e, "2026-10", semi());
  assert.deepEqual([out.qtdDiarias, out.carencia, out.valorDiarias, out.totalServicos, out.total], [1, 1, 0, 52.75, 52.75]);
  const nov = calcularMes(e, "2026-11", semi());
  // 01 e 02/11 ainda são carência; 03 a 19/11 = 17 diárias
  assert.deepEqual([nov.qtdDiarias, nov.carencia, nov.valorDiarias, nov.servicosEntrada, nov.totalServicos], [19, 2, 170, null, 46.25]);
});

test("Seminovo: saiu e voltou = nova passagem, com nova carência e novo recebimento", () => {
  const primeira = calcularMes(estadia("2026-09-03", "2026-11-09", dez("2026-09-03")), "2026-11", semi());
  assert.deepEqual([primeira.qtdDiarias, primeira.carencia, primeira.totalServicos], [8, 0, 46.25]);
  const volta = calcularMes(estadia("2026-11-12", null, dez("2026-11-12")), "2026-11", semi());
  assert.deepEqual([volta.qtdDiarias, volta.carencia, volta.valorDiarias, volta.totalServicos], [19, 3, 160, 52.75]);
});
