import ExcelJS from "exceljs";
import { criarClienteServidor } from "@/lib/supabase/server";
import { podeUsarAlguma } from "@/lib/acesso";
import { calcularResumoDoMes, lerFechamento, mesAtual, mesValido, nomeDoMes } from "@/lib/financeiro";
import { formatarDia } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { NOME_CATEGORIA } from "@/lib/tipos";

// Excel do fechamento mensal de diárias (ou prévia, se o fechamento ainda não foi gerado).
export async function GET(request: Request) {
  const supabase = await criarClienteServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) return new Response("Não autorizado", { status: 401 });
  if (!(await podeUsarAlguma(["financeiro"]))) return new Response("Sem permissão", { status: 403 });

  const mes = new URL(request.url).searchParams.get("mes");
  if (!mesValido(mes) || mes > mesAtual()) return new Response("Mês inválido", { status: 400 });

  const salvo = await lerFechamento(mes);
  const resumo = salvo?.resumo ?? (await calcularResumoDoMes(mes));
  const situacao = salvo
    ? salvo.fechamento.situacao === "enviado"
      ? "FECHAMENTO ENVIADO"
      : "FECHAMENTO GERADO"
    : resumo.emAndamento
      ? `PRÉVIA · mês em andamento, valores até ${formatarDia(resumo.ate)}`
      : "PRÉVIA · fechamento ainda não gerado";

  const wb = new ExcelJS.Workbook();
  wb.creator = "Guinas Park";
  const ws = wb.addWorksheet(`Diárias ${mes}`, { views: [{ state: "frozen", ySplit: 4 }] });
  ws.columns = [
    { key: "placa", width: 12 },
    { key: "categoria", width: 11 },
    { key: "entrada", width: 12 },
    { key: "saida", width: 12 },
    { key: "dias", width: 12 },
    { key: "carencia", width: 10 },
    { key: "cobrados", width: 13 },
    { key: "diaria", width: 16 },
    { key: "total", width: 15 },
    { key: "periodos", width: 48 },
  ];

  const titulo = ws.addRow([`GUINAS PARK · FECHAMENTO DE DIÁRIAS · ${nomeDoMes(mes).toUpperCase()} · STELLANTIS`]);
  titulo.font = { bold: true, size: 14 };
  ws.mergeCells(1, 1, 1, 10);
  ws.addRow([situacao]).font = { italic: true, color: { argb: "FF666666" } };
  ws.mergeCells(2, 1, 2, 10);
  ws.addRow([]);

  const cab = ws.addRow([
    "Placa", "Categoria", "Entrada", "Saída", "Dias no mês", "Carência", "Dias cobrados", "Diária (R$)", "Total (R$)", "Períodos cobrados",
  ]);
  cab.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF000000" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
  });

  const moeda = '"R$" #,##0.00';
  const primeira = ws.rowCount + 1;
  for (const l of resumo.linhas) {
    const valores = [...new Set(l.trechos.map((t) => t.valor))];
    const linha = ws.addRow({
      placa: formatarPlaca(l.placa),
      categoria: NOME_CATEGORIA[l.categoria],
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
    if (valores.length === 1) linha.getCell("diaria").numFmt = moeda;
    linha.getCell("total").numFmt = moeda;
  }
  const ultima = ws.rowCount;

  const totalLinha = ws.addRow({
    placa: `TOTAL · ${resumo.veiculos} veículo(s)`,
    cobrados: resumo.linhas.length ? { formula: `SUM(G${primeira}:G${ultima})`, result: resumo.diasCobrados } : 0,
    total: resumo.linhas.length ? { formula: `SUM(I${primeira}:I${ultima})`, result: resumo.total } : 0,
  });
  totalLinha.font = { bold: true };
  totalLinha.getCell("total").numFmt = moeda;
  totalLinha.eachCell({ includeEmpty: true }, (c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9D9D9" } };
  });

  const buffer = await wb.xlsx.writeBuffer();
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="fechamento-diarias-${mes}${salvo ? "" : "-previa"}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
