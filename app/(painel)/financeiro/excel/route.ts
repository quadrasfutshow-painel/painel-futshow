import ExcelJS from "exceljs";
import { criarClienteServidor } from "@/lib/supabase/server";
import { podeUsarAlguma } from "@/lib/acesso";
import { calcularResumoDoMes, lerFechamento, mesAtual, mesValido, nomeDoMes, type ResumoMes } from "@/lib/financeiro";
import { formatarDia } from "@/lib/datas";
import { formatarPlaca, normalizarPlaca } from "@/lib/placa";
import type { Categoria } from "@/lib/tipos";

// CNPJ que aparece no topo da medição 0 KM enviada ao cliente (igual à planilha do cliente).
const CNPJ_MEDICAO_0KM = "28.771.680/0001-66";
const MOEDA = '"R$" #,##0.00';

// Excel do fechamento mensal (ou prévia, se o fechamento ainda não foi gerado), por categoria.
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
  const situacao = salvo
    ? salvo.fechamento.situacao === "enviado"
      ? "FECHAMENTO ENVIADO"
      : "FECHAMENTO GERADO"
    : resumo.emAndamento
      ? `PRÉVIA · mês em andamento, valores até ${formatarDia(resumo.ate)}`
      : "PRÉVIA · fechamento ainda não gerado";

  const wb = new ExcelJS.Workbook();
  wb.creator = "Guinas Park";
  if (categoria === "0KM") medicao0km(wb, resumo, previa);
  else planilhaSeminovos(wb, resumo, situacao);

  const nome = categoria === "0KM" ? `medicao-0km-${mes}` : `fechamento-seminovos-${mes}`;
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

// Layout da aba "Medição" do cliente (colunas A a Q), com as mesmas fórmulas para quem conferir.
function medicao0km(wb: ExcelJS.Workbook, resumo: ResumoMes, previa: boolean) {
  const ws = wb.addWorksheet("Medição", { views: [{ state: "frozen", ySplit: 2 }] });
  const larguras = [18, 11, 13, 14, 12, 12, 10, 10, 9, 11, 12, 14, 11, 13, 13, 13, 14];
  larguras.forEach((w, i) => (ws.getColumn(i + 1).width = w));

  const linhas = resumo.linhas;
  const primeira = 3;
  const ultima = primeira + Math.max(linhas.length, 1) - 1;

  // Linha 1: título, CNPJ e totais (SUBTOTAL, como na planilha do cliente).
  const topo = ws.getRow(1);
  topo.getCell(1).value = `Demonstrativo de Faturamento 0 KM: ${nomeDoMes(resumo.mes)}${previa ? " (PRÉVIA)" : ""}`;
  topo.getCell(5).value = CNPJ_MEDICAO_0KM;
  const somas: Record<number, number> = {
    11: resumo.totalDiarias,
    12: soma(linhas, (l) => l.servicos?.checklist ?? 0),
    13: soma(linhas, (l) => l.servicos?.lavagem ?? 0),
    14: soma(linhas, (l) => l.servicos?.combustivel ?? 0),
    15: soma(linhas, (l) => l.servicos?.abastecimento ?? 0),
    16: soma(linhas, (l) => l.servicos?.movimentacao ?? 0),
    17: resumo.total,
  };
  for (const [col, valor] of Object.entries(somas)) {
    const c = topo.getCell(Number(col));
    const letra = c.address.replace(/\d+/g, "");
    c.value = { formula: `SUBTOTAL(9,${letra}${primeira}:${letra}${ultima})`, result: valor };
    c.numFmt = MOEDA;
  }
  topo.font = { bold: true, size: 12 };

  const cab = ws.getRow(2);
  cab.values = [
    "Status", "Placa", "Modelo", "Data Inicial Entrada", "Período de Cobrança INICIO", "Período de Cobrança FINAL",
    "Valor da Diária", "Qtd Diárias", "Carência Diárias", "Desconto carência", "Valor Devido Diárias",
    "Valor do Check List/Preparação completa", "Lavagem", "valor combustivel", "Abastecimento",
    "Movimentação dos veículos", "Valor Final Cobrado Por Placa",
  ];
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
    const diaria = l.diaria ?? 0;
    // Se a diária mudou no mês (ou faltou valor), o "valor devido" vai como número; senão, fórmula igual à do cliente.
    const umValor = new Set(l.trechos.map((t) => t.valor)).size <= 1 && l.semValor === 0;
    const s = l.servicos;
    row.values = [
      s ? null : "VEÍCULO EM PÁTIO",
      normalizarPlaca(l.placa),
      null,
      dataExcel(l.entrada),
      dataExcel(l.inicio),
      dataExcel(l.fim),
      diaria,
      l.diasNoMes,
      l.diasCarencia,
      { formula: `I${r}*G${r}`, result: l.descontoCarencia },
      umValor ? { formula: `IF((H${r}*G${r})-J${r}<0,0,(H${r}*G${r})-J${r})`, result: l.valorDiarias } : l.valorDiarias,
      s?.checklist ?? 0,
      s?.lavagem ?? 0,
      s?.combustivel ?? 0,
      s?.abastecimento ?? 0,
      s?.movimentacao ?? 0,
      { formula: `SUM(K${r}:P${r})`, result: l.total },
    ];
    for (const c of [4, 5, 6]) row.getCell(c).numFmt = "dd/mm/yyyy";
    for (const c of [7, 10, 11, 12, 13, 14, 15, 16, 17]) row.getCell(c).numFmt = MOEDA;
    row.getCell(17).font = { bold: true };
  });
  ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: 17 } };
}

function soma<T>(lista: T[], f: (x: T) => number): number {
  return Math.round(lista.reduce((s, x) => s + f(x), 0) * 100) / 100;
}

function planilhaSeminovos(wb: ExcelJS.Workbook, resumo: ResumoMes, situacao: string) {
  const ws = wb.addWorksheet(`Seminovos ${resumo.mes}`, { views: [{ state: "frozen", ySplit: 4 }] });
  ws.columns = [
    { key: "placa", width: 12 },
    { key: "entrada", width: 12 },
    { key: "saida", width: 12 },
    { key: "dias", width: 12 },
    { key: "carencia", width: 10 },
    { key: "cobrados", width: 13 },
    { key: "diaria", width: 16 },
    { key: "total", width: 15 },
    { key: "periodos", width: 48 },
  ];

  const titulo = ws.addRow([`GUINAS PARK · FECHAMENTO DE DIÁRIAS SEMINOVOS · ${nomeDoMes(resumo.mes).toUpperCase()} · STELLANTIS`]);
  titulo.font = { bold: true, size: 14 };
  ws.mergeCells(1, 1, 1, 9);
  ws.addRow([situacao]).font = { italic: true, color: { argb: "FF666666" } };
  ws.mergeCells(2, 1, 2, 9);
  ws.addRow([]);

  const cab = ws.addRow(["Placa", "Entrada", "Saída", "Dias no mês", "Carência", "Dias cobrados", "Diária (R$)", "Total (R$)", "Períodos cobrados"]);
  cab.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF000000" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
  });

  const primeira = ws.rowCount + 1;
  for (const l of resumo.linhas) {
    const valores = [...new Set(l.trechos.map((t) => t.valor))];
    const linha = ws.addRow({
      placa: formatarPlaca(l.placa),
      entrada: formatarDia(l.entrada),
      saida: l.saida ? formatarDia(l.saida) : "no pátio",
      dias: l.diasNoMes,
      carencia: l.diasCarencia,
      cobrados: l.diasCobrados,
      diaria: valores.length === 1 ? valores[0] : valores.map((v) => v.toFixed(2).replace(".", ",")).join(" / "),
      total: l.total,
      periodos: l.trechos
        .map((t) => `${formatarDia(t.de)} a ${formatarDia(t.ate)}: ${t.dias} × ${t.valor.toFixed(2).replace(".", ",")}`)
        .join("; "),
    });
    if (valores.length === 1) linha.getCell("diaria").numFmt = MOEDA;
    linha.getCell("total").numFmt = MOEDA;
  }
  const ultima = ws.rowCount;

  const totalLinha = ws.addRow({
    placa: `TOTAL · ${resumo.veiculos} veículo(s)`,
    cobrados: resumo.linhas.length ? { formula: `SUM(F${primeira}:F${ultima})`, result: resumo.diasCobrados } : 0,
    total: resumo.linhas.length ? { formula: `SUM(H${primeira}:H${ultima})`, result: resumo.total } : 0,
  });
  totalLinha.font = { bold: true };
  totalLinha.getCell("total").numFmt = MOEDA;
  totalLinha.eachCell({ includeEmpty: true }, (c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9D9D9" } };
  });
}
