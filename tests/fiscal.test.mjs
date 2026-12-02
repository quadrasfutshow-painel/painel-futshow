// Testes da nota fiscal de serviço (lib/fiscal.ts). Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { FISCAL_PADRAO, calcularImpostos, documentoValido, faltasPessoa, montarDiscriminacao } from "../lib/fiscal.ts";

test("CNPJ e CPF: dígitos verificadores", () => {
  assert.equal(documentoValido("28.771.680/0001-66"), true); // Futshow (prestador)
  assert.equal(documentoValido("28771680000167"), false);
  assert.equal(documentoValido("11111111111111"), false);
  assert.equal(documentoValido("529.982.247-25"), true); // CPF de exemplo válido
  assert.equal(documentoValido("52998224724"), false);
  assert.equal(documentoValido("123"), false);
});

test("Impostos: ISS 5% sobre o valor; IBS 0,10% e CBS 0,90% sobre o valor sem o ISS", () => {
  const r = calcularImpostos(1000, FISCAL_PADRAO);
  assert.deepEqual(r, { valorServicos: 1000, iss: 50, baseIbsCbs: 950, ibs: 0.95, cbs: 8.55 });
  const r2 = calcularImpostos(641.17, FISCAL_PADRAO);
  assert.equal(r2.iss, 32.06);
  assert.equal(r2.baseIbsCbs, 609.11);
  assert.equal(r2.ibs, 0.61);
  assert.equal(r2.cbs, 5.48);
});

test("Discriminação: OS, placa, um item por linha e texto final", () => {
  const texto = montarDiscriminacao(
    {
      os: "62078385",
      placa: "TXN2C41",
      itens: [
        { descricao: "POLIMENTO", quantidade: 1, valor_unitario: 350 },
        { descricao: "LAVAGEM", quantidade: 1, valor_unitario: 1234.5 },
      ],
    },
    { ...FISCAL_PADRAO, textoFinal: "PAGAMENTO EM 30 DIAS" },
  );
  assert.equal(
    texto,
    "OS - 62078385\nVEÍCULO TXN2C41\n1 - POLIMENTO - R$ 350,00\n2 - LAVAGEM - R$ 1.234,50\n\nPAGAMENTO EM 30 DIAS",
  );
  assert.equal(montarDiscriminacao({ os: null, placa: "ABC1D23", itens: [] }, FISCAL_PADRAO), "VEÍCULO ABC1D23");
});

test("Faltas do tomador", () => {
  assert.deepEqual(faltasPessoa(null, "Tomador"), ["Tomador: não preenchido"]);
  const ok = {
    documento: "28771680000166", razao: "X", email: "", cep: "01001000", logradouro: "PRAÇA DA SÉ",
    numero: "1", complemento: "", bairro: "SÉ", cidade: "SÃO PAULO", uf: "SP",
  };
  assert.deepEqual(faltasPessoa(ok, "Tomador"), []);
  assert.deepEqual(faltasPessoa({ ...ok, uf: "", numero: "" }, "Tomador"), ["Tomador: número", "Tomador: UF"]);
});

test("Discriminação no formato da nota Ticket (NFS-e 5853)", () => {
  const texto = montarDiscriminacao(
    { os: "22011287", placa: "TXQ3B68", itens: [{ descricao: "LAVAGEM GERAL", quantidade: 1, valor_unitario: 70 }] },
    FISCAL_PADRAO,
    "ticket",
  );
  assert.equal(texto, "Ordem de Serviço: 22011287\n\n\nPlaca:TXQ3B68\n\nLAVAGEM GERAL");
});

test("Impostos da NFS-e 5853 (R$ 70,00)", () => {
  assert.deepEqual(calcularImpostos(70, FISCAL_PADRAO), { valorServicos: 70, iss: 3.5, baseIbsCbs: 66.5, ibs: 0.07, cbs: 0.6 });
});
