import ExcelJS from "exceljs";
import { criarClienteServidor } from "@/lib/supabase/server";
import { acessoAtual, podeUsarAlguma } from "@/lib/acesso";
import { formatarPlaca } from "@/lib/placa";
import { gerarRelatorio, lerFiltro, semValores } from "@/lib/relatorios";

// Excel do relatório escolhido na tela (mesmo filtro, mesmas colunas).
export async function GET(request: Request) {
  const supabase = await criarClienteServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) return new Response("Não autorizado", { status: 401 });
  if (!(await podeUsarAlguma(["relatorios"]))) return new Response("Sem permissão", { status: 403 });

  const filtro = lerFiltro(Object.fromEntries(new URL(request.url).searchParams));
  const completo = await gerarRelatorio(filtro);
  const rel = (await acessoAtual())?.verValores ? completo : semValores(completo);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Guinas Park";
  const ws = wb.addWorksheet(rel.titulo, { views: [{ state: "frozen", ySplit: 4 }] });
  ws.columns = rel.colunas.map((c) => ({ width: c.largura }));
  const n = rel.colunas.length;

  ws.addRow([`GUINAS PARK · ${rel.titulo.toUpperCase()} · ${rel.filtro.toUpperCase()}${filtro.tipo === "oficina" ? "" : " · STELLANTIS"}`]).font = { bold: true, size: 14 };
  ws.mergeCells(1, 1, 1, n);
  ws.addRow([rel.resumo.map((r) => `${r.rotulo}: ${r.valor}${r.dinheiro ? ` (${r.dinheiro})` : ""}`).join("  ·  ")]).font = {
    italic: true,
    color: { argb: "FF666666" },
  };
  ws.mergeCells(2, 1, 2, n);
  ws.addRow([]);

  const cab = ws.addRow(rel.colunas.map((c) => c.titulo));
  cab.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF000000" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
  });

  for (const linha of rel.linhas) {
    const row = ws.addRow(
      linha.map((v, i) => (rel.colunas[i].tipo === "placa" && v ? formatarPlaca(String(v)) : v === "" ? null : v)),
    );
    rel.colunas.forEach((c, i) => {
      if (c.tipo === "dinheiro") row.getCell(i + 1).numFmt = '"R$" #,##0.00';
      if ((c.largura ?? 0) >= 30) row.getCell(i + 1).alignment = { wrapText: true, vertical: "top" };
    });
  }

  // Relatório da oficina: linha de totais das colunas de dinheiro (fórmula SOMA, como na planilha).
  if (filtro.tipo === "oficina" && rel.linhas.length > 0) {
    const primeira = 5;
    const ultima = 4 + rel.linhas.length;
    const total = ws.addRow(
      rel.colunas.map((c, i) => {
        if (i === 0) return "TOTAL";
        if (c.tipo !== "dinheiro") return null;
        const col = ws.getColumn(i + 1).letter;
        return { formula: `SUM(${col}${primeira}:${col}${ultima})` };
      }),
    );
    total.font = { bold: true };
    rel.colunas.forEach((c, i) => {
      if (c.tipo === "dinheiro") total.getCell(i + 1).numFmt = `"R$" #,##0.00`;
    });
  }

  const nome = filtro.tipo === "patio" ? `${filtro.tipo}-${filtro.data}` : filtro.tipo === "oficina" ? `oficina-${filtro.mes}` : `${filtro.tipo}-${filtro.de}-a-${filtro.ate}`;
  const buffer = await wb.xlsx.writeBuffer();
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="relatorio-${nome}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
