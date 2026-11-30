import ExcelJS from "exceljs";
import { criarClienteServidor } from "@/lib/supabase/server";
import { podeUsarAlguma } from "@/lib/acesso";
import { calcularResumoDoMes, lerFechamento, mesAtual, mesValido, nomeDoMes, type LinhaFechamento, type ResumoMes } from "@/lib/financeiro";
import { normalizarPlaca } from "@/lib/placa";
import type { Categoria } from "@/lib/tipos";

// CNPJ que aparece no topo da medição enviada ao cliente (igual às planilhas do cliente).
const CNPJ_MEDICAO = "28.771.680/0001-66";
const MOEDA = '"R$" #,##0.00';

// Colunas de serviço de cada medição, na ordem das planilhas do cliente.
type ColunaServico = { titulo: string; grupo: "entrada" | "saida"; chave: string };
const LAYOUT: Record<Categoria, { titulo: string; chassi: boolean; servicos: ColunaServico[] }> = {
  "0KM": {
    titulo: "Demonstrativo de Faturamento 0 KM",
    chassi: false,
    servicos: [
      { titulo: "Valor do Check List/Preparação completa", grupo: "saida", chave: "checklist" },
      { titulo: "Lavagem", grupo: "saida", chave: "lavagem" },
      { titulo: "valor combustivel", grupo: "saida", chave: "combustivel" },
      { titulo: "Abastecimento", grupo: "saida", chave: "abastecimento" },
      { titulo: "Movimentação dos veículos", grupo: "saida", chave: "movimentacao" },
    ],
  },
  SEMINOVO: {
    titulo: "Demonstrativo de Faturamento Seminovos",
    chassi: true,
    servicos: [
      { titulo: "Valor do Check List/ENTRADA", grupo: "entrada", chave: "checklistEntrada" },
      { titulo: "RECEBIMENTO DEVOLUÇÃO", grupo: "entrada", chave: "recebimento" },
      { titulo: "Valor do Check List/SAÍDA", grupo: "saida", chave: "checklistSaida" },
      { titulo: "Movimentação - solicitado Cliente Stellantis", grupo: "saida", chave: "movimentacao" },
    ],
  },
};

// Excel da medição mensal de uma categoria (ou prévia, se o fechamento ainda não foi gerado).
export async function GET(request: Request) {
  const supabase = await criarClienteServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) return new Response("Não autorizado", { status: 401 });
  if (!(await podeUsarAlguma(["financeiro"]))) return new Response("Sem permissão", { status: 403 });

  const params = new URL(request.url).searchParams;
  const mes = params.get("mes");
  if (!mesValido(mes) || mes > mesAtual()) return new Response("Mês inválido", { status: 400 });
  const categoria: Categoria = params.get("cat") === "seminovo" ? "SEMINOVO" : "0KM";

  const salvo = await lerFechamento(mes, categoria);
  const resumo = salvo?.resumo ?? (await calcularResumoDoMes(mes, categoria));
  const previa = !salvo;

  const wb = new ExcelJS.Workbook();
  wb.creator = "Guinas Park";
  medicao(wb, resumo, categoria, previa);

  const nome = `medicao-${categoria === "0KM" ? "0km" : "seminovos"}-${mes}`;
  const buffer = await wb.xlsx.writeBuffer();
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nome}${previa ? "-previa" : ""}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}

const dataExcel = (dia: string) => new Date(`${dia}T00:00:00Z`);
const letra = (n: number) => String.fromCharCode(64 + n); // 1 → A (até Z)

function valorServico(l: LinhaFechamento, s: ColunaServico): number {
  const grupo = s.grupo === "entrada" ? l.servicosEntrada : l.servicosSaida;
  return grupo?.[s.chave] ?? 0;
}

// Layout da aba "Medição" do cliente, com as mesmas fórmulas para quem conferir.
function medicao(wb: ExcelJS.Workbook, resumo: ResumoMes, categoria: Categoria, previa: boolean) {
  const layout = LAYOUT[categoria];
  const ws = wb.addWorksheet("Medição", { views: [{ state: "frozen", ySplit: 2 }] });

  // Colunas fixas (Chassi só na de Seminovos) + serviços + total.
  const fixas = ["Status", "Placa", "Modelo", ...(layout.chassi ? ["Chassi"] : []), "Data Inicial Entrada",
    "Período de Cobrança INICIO", "Período de Cobrança FINAL", "Valor da Diária", "Qtd Diárias", "Carência Diárias",
    "Desconto carência", "Valor Devido Diárias"];
  const cabecalho = [...fixas, ...layout.servicos.map((s) => s.titulo), "Valor Final Cobrado Por Placa"];
  const col = (titulo: string) => cabecalho.indexOf(titulo) + 1;
  const cDiaria = col("Valor da Diária");
  const cQtd = col("Qtd Diárias");
  const cCar = col("Carência Diárias");
  const cDesc = col("Desconto carência");
  const cDevido = col("Valor Devido Diárias");
  const cPrimServico = cDevido + 1;
  const cTotal = cabecalho.length;
  const [G, H, I, J, K] = [cDiaria, cQtd, cCar, cDesc, cDevido].map(letra);

  cabecalho.forEach((_, i) => (ws.getColumn(i + 1).width = i === 0 ? 18 : i >= cPrimServico - 1 ? 14 : 12));

  const linhas = resumo.linhas;
  const primeira = 3;
  const ultima = primeira + Math.max(linhas.length, 1) - 1;

  // Linha 1: título, CNPJ e totais (SUBTOTAL, como nas planilhas do cliente).
  const topo = ws.getRow(1);
  topo.getCell(1).value = `${layout.titulo}: ${nomeDoMes(resumo.mes)}${previa ? " (PRÉVIA)" : ""}`;
  topo.getCell(col("Data Inicial Entrada")).value = "FUTSHOW";
  topo.getCell(col("Período de Cobrança FINAL")).value = CNPJ_MEDICAO;
  const somas: [number, number][] = [
    [cDevido, resumo.totalDiarias],
    ...layout.servicos.map((s, i): [number, number] => [cPrimServico + i, soma(linhas, (l) => valorServico(l, s))]),
    [cTotal, resumo.total],
  ];
  for (const [c, valor] of somas) {
    const cel = topo.getCell(c);
    cel.value = { formula: `SUBTOTAL(9,${letra(c)}${primeira}:${letra(c)}${ultima})`, result: valor };
    cel.numFmt = MOEDA;
  }
  topo.font = { bold: true, size: 12 };

  const cab = ws.getRow(2);
  cab.values = cabecalho;
  cab.height = 42;
  cab.eachCell((c) => {
    c.font = { bold: true, size: 10 };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD8D8D8" } };
    c.alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
    c.border = { bottom: { style: "thin" } };
  });

  linhas.forEach((l, i) => {
    const r = primeira + i;
    const row = ws.getRow(r);
    const saiu = l.saida !== null && l.saida <= l.fim;
    // Se a diária mudou no mês (ou faltou valor), o "valor devido" vai como número; senão, fórmula igual à do cliente.
    const umValor = new Set(l.trechos.map((t) => t.valor)).size <= 1 && l.semValor === 0;
    const valores: ExcelJS.CellValue[] = [
      saiu ? null : "VEÍCULO EM PÁTIO",
      normalizarPlaca(l.placa),
      null,
      ...(layout.chassi ? [null] : []),
      dataExcel(l.entrada),
      dataExcel(l.inicio),
      dataExcel(l.fim),
      l.diaria ?? 0,
      l.diasNoMes,
      l.diasCarencia,
      { formula: `${I}${r}*${G}${r}`, result: l.descontoCarencia },
      umValor
        ? { formula: `IF((${H}${r}*${G}${r})-${J}${r}<0,0,(${H}${r}*${G}${r})-${J}${r})`, result: l.valorDiarias }
        : l.valorDiarias,
      ...layout.servicos.map((s) => valorServico(l, s)),
      { formula: `SUM(${K}${r}:${letra(cTotal - 1)}${r})`, result: l.total },
    ];
    row.values = valores;
    for (const c of [col("Data Inicial Entrada"), col("Período de Cobrança INICIO"), col("Período de Cobrança FINAL")]) {
      row.getCell(c).numFmt = "dd/mm/yyyy";
    }
    for (let c = cDiaria; c <= cTotal; c++) if (c !== cQtd && c !== cCar) row.getCell(c).numFmt = MOEDA;
    row.getCell(cTotal).font = { bold: true };
  });
  ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: cTotal } };
}

function soma<T>(lista: T[], f: (x: T) => number): number {
  return Math.round(lista.reduce((s, x) => s + f(x), 0) * 100) / 100;
}
