// Testes do cálculo das diárias com os exemplos confirmados pelo usuário (PROJETO.md, seção 6).
// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularMes, limitesDoMes } from "../lib/diarias.ts";

const estadia = (entrada, saida, diarias) => ({ entrada, saida, diarias });
const v = (valor, desde) => ({ valor, desde });

test("ficou 1 a 3 dias: nada a cobrar (carência)", () => {
  for (const saida of ["2026-11-10", "2026-11-11", "2026-11-12"]) {
    const r = calcularMes(estadia("2026-11-10", saida, [v(40, "2026-11-10")]), "2026-11");
    assert.equal(r.diasCobrados, 0);
    assert.equal(r.total, 0);
  }
});

test("entrada e saída no mesmo dia: 1 dia, dentro da carência", () => {
  const r = calcularMes(estadia("2026-11-10", "2026-11-10", [v(40, "2026-11-10")]), "2026-11");
  assert.deepEqual([r.diasNoMes, r.diasCarencia, r.diasCobrados, r.total], [1, 1, 0, 0]);
});

test("4º dia já é cobrado", () => {
  const r = calcularMes(estadia("2026-11-10", "2026-11-13", [v(40, "2026-11-10")]), "2026-11");
  assert.deepEqual([r.diasNoMes, r.diasCarencia, r.diasCobrados, r.total], [4, 3, 1, 40]);
});

test("entrou 20/11, saiu 10/12: novembro 11 − 3 = 8; dezembro 10", () => {
  const e = estadia("2026-11-20", "2026-12-10", [v(40, "2026-11-20")]);
  const nov = calcularMes(e, "2026-11");
  assert.deepEqual([nov.diasNoMes, nov.diasCarencia, nov.diasCobrados, nov.total], [11, 3, 8, 320]);
  const dez = calcularMes(e, "2026-12");
  assert.deepEqual([dez.diasNoMes, dez.diasCarencia, dez.diasCobrados, dez.total], [10, 0, 10, 400]);
});

test("entrou 30/11: carência 30/11, 01/12 e 02/12; dezembro cobra a partir de 03/12", () => {
  const e = estadia("2026-11-30", null, [v(40, "2026-11-30")]);
  const nov = calcularMes(e, "2026-11");
  assert.deepEqual([nov.diasNoMes, nov.diasCarencia, nov.diasCobrados, nov.total], [1, 1, 0, 0]);
  const dez = calcularMes(e, "2026-12"); // ainda no pátio: conta até o fim do mês
  assert.deepEqual([dez.diasNoMes, dez.diasCarencia, dez.diasCobrados], [31, 2, 29]);
  assert.equal(dez.trechos[0].de, "2026-12-03");
});

test("saiu 05/11 e voltou 20/11: 1ª estadia 2 diárias; 2ª ganha nova carência", () => {
  const primeira = calcularMes(estadia("2026-11-01", "2026-11-05", [v(40, "2026-11-01")]), "2026-11");
  assert.equal(primeira.diasCobrados, 2);
  const segunda = calcularMes(estadia("2026-11-20", "2026-11-25", [v(40, "2026-11-20")]), "2026-11");
  assert.deepEqual([segunda.diasNoMes, segunda.diasCarencia, segunda.diasCobrados], [6, 3, 3]);
  assert.equal(segunda.trechos[0].de, "2026-11-23");
});

test("diária R$ 30 desde 01/11, muda para R$ 40 em 10/11, sai 15/11: total R$ 420", () => {
  const r = calcularMes(
    estadia("2026-11-01", "2026-11-15", [v(30, "2026-11-01"), v(40, "2026-11-10")]),
    "2026-11",
  );
  assert.equal(r.total, 420);
  assert.deepEqual(
    r.trechos.map((t) => [t.de, t.ate, t.dias, t.valor, t.subtotal]),
    [
      ["2026-11-04", "2026-11-09", 6, 30, 180],
      ["2026-11-10", "2026-11-15", 6, 40, 240],
    ],
  );
});

test("mudança de valor no mês seguinte não altera o mês anterior", () => {
  const e = estadia("2026-11-01", null, [v(30, "2026-11-01"), v(50, "2026-12-01")]);
  assert.equal(calcularMes(e, "2026-11").total, 27 * 30); // 30 dias − 3 de carência
  assert.equal(calcularMes(e, "2026-12").total, 31 * 50);
});

test("carro ainda no pátio: previsão conta só até hoje", () => {
  const r = calcularMes(estadia("2026-11-01", null, [v(40, "2026-11-01")]), "2026-11", { ate: "2026-11-28" });
  assert.deepEqual([r.diasNoMes, r.diasCarencia, r.diasCobrados, r.total], [28, 3, 25, 1000]);
});

test("carro que entrou há meses (inventário): mês cheio, sem carência", () => {
  const r = calcularMes(estadia("2026-06-15", null, [v(35, "2026-06-15")]), "2026-12");
  assert.deepEqual([r.diasNoMes, r.diasCarencia, r.diasCobrados, r.total], [31, 0, 31, 1085]);
});

test("estadia fora do mês: nada", () => {
  const r = calcularMes(estadia("2026-10-01", "2026-10-20", [v(40, "2026-10-01")]), "2026-11");
  assert.deepEqual([r.diasNoMes, r.total], [0, 0]);
});

test("virada do ano e fevereiro bissexto", () => {
  const e = estadia("2026-12-30", "2027-01-05", [v(40, "2026-12-30")]);
  assert.deepEqual([calcularMes(e, "2026-12").diasCobrados, calcularMes(e, "2027-01").diasCobrados], [0, 4]);
  assert.deepEqual(limitesDoMes("2028-02"), { inicio: "2028-02-01", fim: "2028-02-29" });
  assert.deepEqual(limitesDoMes("2027-02"), { inicio: "2027-02-01", fim: "2027-02-28" });
});

test("centavos: 3 dias de R$ 33,33 = R$ 99,99", () => {
  const r = calcularMes(estadia("2026-11-01", "2026-11-06", [v(33.33, "2026-11-01")]), "2026-11");
  assert.equal(r.total, 99.99);
});

test("dia cobrado sem diária definida é sinalizado", () => {
  const r = calcularMes(estadia("2026-11-01", "2026-11-10", [v(40, "2026-11-08")]), "2026-11");
  assert.equal(r.semValor, 4); // 04 a 07/11 sem valor
  assert.equal(r.total, 120); // 08 a 10/11
});

// ---------------------------------------------------------------------
// Regra do 0 KM (medição do cliente, outubro/2026)
// ---------------------------------------------------------------------
import { calcularMes0km } from "../lib/diarias.ts";

const SERV = { checklist: 35, lavagem: 50, combustivel: 35, abastecimento: 9.75, movimentacao: 11.25 };
const op = (ate) => ({ carencia: 3, servicos: SERV, ate });
const oito = (desde) => [v(8, desde)];

test("0 KM: exemplo da planilha (13/08 a 19/08) = 6 diárias, carência 24, devido 24, total 165", () => {
  const r = calcularMes0km(estadia("2026-08-13", "2026-08-19", oito("2026-08-13")), "2026-08", op());
  assert.deepEqual([r.qtdDiarias, r.carencia, r.descontoCarencia, r.valorDiarias, r.totalServicos, r.total], [6, 3, 24, 24, 141, 165]);
  assert.equal(r.inicio, "2026-08-13");
  assert.equal(r.fim, "2026-08-19");
});

test("0 KM: no pátio o mês inteiro paga o mês completo (31 em outubro, 30 em novembro), sem carência e sem serviços", () => {
  const e = estadia("2026-06-19", null, oito("2026-06-19"));
  const out = calcularMes0km(e, "2026-10", op());
  assert.deepEqual([out.qtdDiarias, out.carencia, out.valorDiarias, out.servicos, out.total], [31, 0, 248, null, 248]);
  assert.deepEqual([out.inicio, out.fim], ["2026-10-01", "2026-10-31"]);
  const nov = calcularMes0km(e, "2026-11", op());
  assert.deepEqual([nov.qtdDiarias, nov.total], [30, 240]);
});

test("0 KM: entrou 22/10 e ficou no pátio = 10 diárias − 3 de carência = R$ 56", () => {
  const r = calcularMes0km(estadia("2026-10-22", null, oito("2026-10-22")), "2026-10", op());
  assert.deepEqual([r.qtdDiarias, r.carencia, r.descontoCarencia, r.valorDiarias, r.total], [10, 3, 24, 56, 56]);
});

test("0 KM: vinha de agosto e saiu 16/10 = 15 diárias + R$ 141 de serviços (planilha: R$ 261)", () => {
  const r = calcularMes0km(estadia("2026-08-03", "2026-10-16", oito("2026-08-03")), "2026-10", op());
  assert.deepEqual([r.qtdDiarias, r.carencia, r.valorDiarias, r.totalServicos, r.total], [15, 0, 120, 141, 261]);
});

test("0 KM: saiu no dia 1º = 0 diárias, mas paga os serviços (planilha: R$ 141)", () => {
  const r = calcularMes0km(estadia("2026-08-17", "2026-10-01", oito("2026-08-17")), "2026-10", op());
  assert.deepEqual([r.qtdDiarias, r.valorDiarias, r.total], [0, 0, 141]);
  const set = calcularMes0km(estadia("2026-08-17", "2026-10-01", oito("2026-08-17")), "2026-09", op());
  assert.deepEqual([set.qtdDiarias, set.servicos, set.total], [30, null, 240]);
});

test("0 KM: entrou e saiu com menos noites que a carência = só serviços, nunca negativo", () => {
  const r = calcularMes0km(estadia("2026-10-29", "2026-10-30", oito("2026-10-29")), "2026-10", op());
  assert.deepEqual([r.qtdDiarias, r.carencia, r.valorDiarias, r.total], [1, 3, 0, 141]);
});

test("0 KM: carência não passa para o mês seguinte (entrou 30/10, ficou)", () => {
  const e = estadia("2026-10-30", null, oito("2026-10-30"));
  assert.equal(calcularMes0km(e, "2026-10", op()).valorDiarias, 0);
  const nov = calcularMes0km(e, "2026-11", op());
  assert.deepEqual([nov.qtdDiarias, nov.carencia, nov.valorDiarias], [30, 0, 240]);
});

test("0 KM: saiu no mês seguinte conta o mês todo e os serviços ficam para o mês da saída", () => {
  const e = estadia("2026-10-10", "2026-11-05", oito("2026-10-10"));
  const out = calcularMes0km(e, "2026-10", op());
  assert.deepEqual([out.qtdDiarias, out.servicos, out.fim], [22, null, "2026-10-31"]);
  const nov = calcularMes0km(e, "2026-11", op());
  assert.deepEqual([nov.qtdDiarias, nov.carencia, nov.totalServicos, nov.total], [4, 0, 141, 173]);
});

test("0 KM: fora do mês não aparece; previsão do mês atual conta até hoje", () => {
  assert.equal(calcularMes0km(estadia("2026-11-02", null, oito("2026-11-02")), "2026-10", op()), null);
  assert.equal(calcularMes0km(estadia("2026-08-02", "2026-09-20", oito("2026-08-02")), "2026-10", op()), null);
  const r = calcularMes0km(estadia("2026-11-01", null, oito("2026-11-01")), "2026-11", op("2026-11-10"));
  assert.deepEqual([r.qtdDiarias, r.fim, r.valorDiarias], [10, "2026-11-10", 56]);
});

test("0 KM: diária muda no meio do mês (vale dali para frente)", () => {
  const e = estadia("2026-09-01", "2026-10-11", [v(8, "2026-09-01"), v(10, "2026-10-06")]);
  const r = calcularMes0km(e, "2026-10", op());
  // 01–05/10: 5 × 8 = 40; 06–10/10: 5 × 10 = 50
  assert.deepEqual([r.qtdDiarias, r.valorDiarias, r.diaria, r.total], [10, 90, 10, 231]);
});
