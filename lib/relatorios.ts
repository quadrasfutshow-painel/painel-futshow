import "server-only";
import { mostrarHorario } from "@/lib/programacao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP, diasNoPatio, formatarDataHora, formatarDia, formatarDinheiro } from "@/lib/datas";
import { centavos } from "@/lib/diarias";
import { lerConfig } from "@/lib/config";
import {
  CLIENTES_ORCAMENTO,
  NOME_CATEGORIA,
  NOME_CLIENTE,
  NOME_SITUACAO_ORCAMENTO,
  SITUACOES_ORCAMENTO,
  contaNaOficina,
  type Categoria,
  type ClienteOrcamento,
  type SituacaoOrcamento,
} from "@/lib/tipos";

// ---------------------------------------------------------------------------
// Formato comum: a mesma estrutura vira a tabela da tela e o Excel.
// ---------------------------------------------------------------------------

export type TipoColuna = "texto" | "numero" | "dinheiro" | "placa";
export type Coluna = { titulo: string; tipo?: TipoColuna; largura: number; valor?: boolean };
export type Celula = string | number | null;
export type ItemResumo = { rotulo: string; valor: string; dinheiro?: string };

export type Relatorio = {
  titulo: string;
  filtro: string; // texto do período / data, para o cabeçalho
  colunas: Coluna[];
  linhas: Celula[][];
  resumo: ItemResumo[];
};

export const TIPOS = [
  { chave: "patio", nome: "Posição do pátio" },
  { chave: "movimento", nome: "Entradas e saídas" },
  { chave: "oficina", nome: "Relatório da oficina (mês)" },
  { chave: "orcamentos", nome: "Orçamentos" },
  { chave: "retiradas", nome: "Retiradas" },
] as const;
export type TipoRelatorio = (typeof TIPOS)[number]["chave"];

export type Filtro = { tipo: TipoRelatorio; data: string; de: string; ate: string; mes: string; erro?: string };

const DIA = 86_400_000;
const somarDias = (dia: string, n: number) =>
  new Date(Date.parse(`${dia}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10);
const inicioISO = (dia: string) => new Date(`${dia}T00:00:00-03:00`).toISOString();
const diaValido = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));

/** Lê o filtro do endereço (?r=...&data=...&de=...&ate=...&mes=...), com padrões seguros. */
export function lerFiltro(p: Record<string, string | string[] | undefined>): Filtro {
  const hoje = dataSP();
  const tipo = (TIPOS.find((t) => t.chave === p.r)?.chave ?? "patio") as TipoRelatorio;
  let data = diaValido(p.data) ? p.data : hoje;
  if (data > hoje) data = hoje;
  let de = diaValido(p.de) ? p.de : `${hoje.slice(0, 8)}01`;
  let ate = diaValido(p.ate) ? p.ate : hoje;
  const mes = typeof p.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(p.mes) ? p.mes : hoje.slice(0, 7);
  let erro: string | undefined;
  if (de > ate) [de, ate] = [ate, de];
  if ((Date.parse(ate) - Date.parse(de)) / DIA > 366) {
    erro = "Período maior que 1 ano: mostrando só os 366 dias a partir do início.";
    ate = somarDias(de, 366);
  }
  return { tipo, data, de, ate, mes, erro };
}

/** Busca todas as linhas, de 1000 em 1000 (o limite de cada consulta). */
async function todas<T>(
  consulta: (de: number, ate: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const saida: T[] = [];
  for (let pagina = 0; ; pagina++) {
    const { data, error } = await consulta(pagina * 1000, pagina * 1000 + 999);
    if (error) throw new Error("Não foi possível carregar o relatório.");
    const lista = (data ?? []) as T[];
    saida.push(...lista);
    if (lista.length < 1000) return saida;
  }
}

/** Esconde as colunas e números de dinheiro de quem não tem "ver valores". */
export function semValores(r: Relatorio): Relatorio {
  const manter = r.colunas.map((c) => !c.valor);
  return {
    ...r,
    colunas: r.colunas.filter((_, i) => manter[i]),
    linhas: r.linhas.map((l) => l.filter((_, i) => manter[i])),
    resumo: r.resumo.map(({ rotulo, valor }) => ({ rotulo, valor })),
  };
}

export async function gerarRelatorio(f: Filtro): Promise<Relatorio> {
  if (f.tipo === "movimento") return movimento(f.de, f.ate);
  if (f.tipo === "orcamentos") return orcamentos(f.de, f.ate);
  if (f.tipo === "oficina") return relatorioOficina(f.mes);
  if (f.tipo === "retiradas") return retiradas(f.de, f.ate);
  return posicaoPatio(f.data);
}

const periodo = (de: string, ate: string) => `${formatarDia(de)} a ${formatarDia(ate)}`;
const porCategoria = (lista: { categoria: Categoria }[]) => {
  const zero = lista.filter((e) => e.categoria === "0KM").length;
  return `0 KM: ${zero} · Seminovos: ${lista.length - zero}`;
};

// ---------------------------------------------------------------------------
// 1. Posição do pátio em uma data (no fim do dia; hoje = agora)
// ---------------------------------------------------------------------------

type EstadiaPatio = {
  categoria: Categoria;
  entrada_em: string;
  saida_em: string | null;
  situacao: "aguardando_aprovacao" | "no_patio" | "saiu";
  avaria: boolean;
  avaria_descricao: string | null;
  observacoes: string | null;
  veiculos: { placa: string } | null;
  estadia_diarias: { valor: number; vigente_desde: string }[];
};

async function posicaoPatio(data: string): Promise<Relatorio> {
  const supabase = await criarClienteServidor();
  const hoje = dataSP();
  const corte = data === hoje ? new Date().toISOString() : inicioISO(somarDias(data, 1));
  const ateDia = data === hoje ? null : `${data}T12:00:00-03:00`;

  const lista = await todas<EstadiaPatio>((a, b) =>
    supabase
      .from("estadias")
      .select("categoria, entrada_em, saida_em, situacao, avaria, avaria_descricao, observacoes, veiculos(placa), estadia_diarias(valor, vigente_desde)")
      .in("situacao", ["aguardando_aprovacao", "no_patio", "saiu"])
      .lt("entrada_em", corte)
      .or(`saida_em.is.null,saida_em.gte.${corte}`)
      .order("id")
      .range(a, b),
  );

  const linhas = lista
    .map((e) => {
      const diaria = e.estadia_diarias
        .filter((d) => d.vigente_desde <= data)
        .sort((x, y) => y.vigente_desde.localeCompare(x.vigente_desde))[0];
      const dias = diasNoPatio(e.entrada_em, ateDia);
      return {
        e,
        dias,
        celulas: [
          e.veiculos?.placa ?? "",
          NOME_CATEGORIA[e.categoria],
          formatarDataHora(e.entrada_em),
          dias,
          e.avaria ? `Sim${e.avaria_descricao ? `: ${e.avaria_descricao}` : ""}` : "",
          diaria ? Number(diaria.valor) : null,
          e.situacao === "aguardando_aprovacao" ? "Aguardando aprovação" : "No pátio",
          e.observacoes ?? "",
        ] as Celula[],
      };
    })
    .sort((x, y) => String(x.celulas[0]).localeCompare(String(y.celulas[0])));

  const aguardando = lista.filter((e) => e.situacao === "aguardando_aprovacao").length;
  const { alertaDias } = await lerConfig();
  return {
    titulo: "Posição do pátio",
    filtro: data === hoje ? `agora (${formatarDia(data)})` : `fim do dia ${formatarDia(data)}`,
    colunas: [
      { titulo: "Placa", tipo: "placa", largura: 12 },
      { titulo: "Categoria", largura: 11 },
      { titulo: "Entrada", largura: 17 },
      { titulo: "Dias no pátio", tipo: "numero", largura: 12 },
      { titulo: "Avaria", largura: 30 },
      { titulo: "Diária", tipo: "dinheiro", largura: 13, valor: true },
      { titulo: "Situação", largura: 20 },
      { titulo: "Observações", largura: 40 },
    ],
    linhas: linhas.map((l) => l.celulas),
    resumo: [
      { rotulo: "Carros no pátio", valor: String(lista.length) },
      { rotulo: "Por categoria", valor: porCategoria(lista) },
      { rotulo: "Com avaria", valor: String(lista.filter((e) => e.avaria).length) },
      { rotulo: `Há mais de ${alertaDias} dias`, valor: String(linhas.filter((l) => l.dias > alertaDias).length) },
      ...(aguardando ? [{ rotulo: "Aguardando aprovação", valor: String(aguardando) }] : []),
    ],
  };
}

// ---------------------------------------------------------------------------
// 2. Entradas e saídas no período
// ---------------------------------------------------------------------------

type EstadiaMov = {
  categoria: Categoria;
  entrada_em: string;
  saida_em: string | null;
  saida_como: string | null;
  saida_condutor: string | null;
  veiculos: { placa: string } | null;
};

async function movimento(de: string, ate: string): Promise<Relatorio> {
  const supabase = await criarClienteServidor();
  const ini = inicioISO(de);
  const fim = inicioISO(somarDias(ate, 1));
  const campos = "categoria, entrada_em, saida_em, saida_como, saida_condutor, veiculos(placa)";

  const [entradas, saidas] = await Promise.all([
    todas<EstadiaMov>((a, b) =>
      supabase.from("estadias").select(campos).neq("situacao", "cancelada").gte("entrada_em", ini).lt("entrada_em", fim).order("id").range(a, b),
    ),
    todas<EstadiaMov>((a, b) =>
      supabase.from("estadias").select(campos).eq("situacao", "saiu").gte("saida_em", ini).lt("saida_em", fim).order("id").range(a, b),
    ),
  ]);

  const eventos = [
    ...entradas.map((e) => ({ quando: e.entrada_em, celulas: [formatarDataHora(e.entrada_em), "Entrada", e.veiculos?.placa ?? "", NOME_CATEGORIA[e.categoria], "", "", null] as Celula[] })),
    ...saidas.map((e) => ({
      quando: e.saida_em as string,
      celulas: [
        formatarDataHora(e.saida_em as string),
        "Saída",
        e.veiculos?.placa ?? "",
        NOME_CATEGORIA[e.categoria],
        e.saida_como ?? "",
        e.saida_condutor ?? "",
        diasNoPatio(e.entrada_em, e.saida_em),
      ] as Celula[],
    })),
  ].sort((x, y) => x.quando.localeCompare(y.quando));

  return {
    titulo: "Entradas e saídas",
    filtro: periodo(de, ate),
    colunas: [
      { titulo: "Data e hora", largura: 17 },
      { titulo: "Movimento", largura: 11 },
      { titulo: "Placa", tipo: "placa", largura: 12 },
      { titulo: "Categoria", largura: 11 },
      { titulo: "Saiu como", largura: 24 },
      { titulo: "Condutor", largura: 24 },
      { titulo: "Dias no pátio", tipo: "numero", largura: 12 },
    ],
    linhas: eventos.map((e) => e.celulas),
    resumo: [
      { rotulo: "Entradas", valor: `${entradas.length} (${porCategoria(entradas)})` },
      { rotulo: "Saídas", valor: `${saidas.length} (${porCategoria(saidas)})` },
      { rotulo: "Saldo do período", valor: `${entradas.length - saidas.length >= 0 ? "+" : ""}${entradas.length - saidas.length}` },
    ],
  };
}

// ---------------------------------------------------------------------------
// 3. Orçamentos do período (pela data do orçamento)
// ---------------------------------------------------------------------------

type OrcamentoRel = {
  numero: number;
  cliente: ClienteOrcamento;
  placa: string;
  data: string;
  modelo: string | null;
  situacao: SituacaoOrcamento;
  aprovado_em: string | null;
  concluido_em: string | null;
  pago_em: string | null;
  orcamento_itens: { quantidade: number; valor_unitario: number }[];
};

const NOME_CURTO_ORCAMENTO = NOME_SITUACAO_ORCAMENTO;
const diaDe = (iso: string | null) => (iso ? formatarDia(dataSP(new Date(iso))) : "");

async function orcamentos(de: string, ate: string): Promise<Relatorio> {
  const supabase = await criarClienteServidor();
  const lista = await todas<OrcamentoRel>((a, b) =>
    supabase
      .from("orcamentos")
      .select("numero, cliente, placa, data, modelo, situacao, aprovado_em, concluido_em, pago_em, orcamento_itens(quantidade, valor_unitario)")
      .gte("data", de)
      .lte("data", ate)
      .order("data")
      .order("numero")
      .range(a, b),
  );

  const comTotal = lista.map((o) => ({
    o,
    total: centavos(o.orcamento_itens.reduce((s, i) => s + Number(i.quantidade) * Number(i.valor_unitario), 0)),
  }));
  const grupo = (s: SituacaoOrcamento) => {
    const g = comTotal.filter((x) => x.o.situacao === s);
    return { quantidade: g.length, total: centavos(g.reduce((t, x) => t + x.total, 0)) };
  };
  const ordem = SITUACOES_ORCAMENTO;
  const validos = comTotal.filter((x) => x.o.situacao !== "cancelado");

  return {
    titulo: "Orçamentos",
    filtro: periodo(de, ate),
    colunas: [
      { titulo: "Nº", tipo: "numero", largura: 7 },
      { titulo: "Data", largura: 11 },
      { titulo: "Cliente", largura: 18 },
      { titulo: "Placa", tipo: "placa", largura: 12 },
      { titulo: "Modelo", largura: 22 },
      { titulo: "Situação", largura: 14 },
      { titulo: "Valor", tipo: "dinheiro", largura: 14, valor: true },
      { titulo: "Aprovado em", largura: 12 },
      { titulo: "Finalizado em", largura: 13 },
      { titulo: "Pago em", largura: 12 },
    ],
    linhas: comTotal.map(({ o, total }) => [
      o.numero,
      formatarDia(o.data),
      NOME_CLIENTE[o.cliente],
      o.placa,
      o.modelo ?? "",
      NOME_CURTO_ORCAMENTO[o.situacao],
      total,
      diaDe(o.aprovado_em),
      diaDe(o.concluido_em),
      diaDe(o.pago_em),
    ]),
    resumo: [
      {
        rotulo: "Orçamentos (sem cancelados)",
        valor: String(validos.length),
        dinheiro: formatarDinheiro(centavos(validos.reduce((t, x) => t + x.total, 0))),
      },
      ...ordem.map((s) => {
        const g = grupo(s);
        return { rotulo: NOME_CURTO_ORCAMENTO[s], valor: String(g.quantidade), dinheiro: formatarDinheiro(g.total) };
      }),
    ],
  };
}

// ---------------------------------------------------------------------------
// 3b. Relatório da oficina do mês (no formato da planilha de gerenciamento)
//     Mês do orçamento = mês da entrada; "após dia 25" = lança no mês seguinte.
//     Stellantis Ticket entra sempre; os demais a partir de aprovado (Pendente).
// ---------------------------------------------------------------------------

type OrcamentoOficina = {
  numero: number;
  cliente: ClienteOrcamento;
  placa: string;
  data: string;
  modelo: string | null;
  situacao: SituacaoOrcamento;
  nota_fiscal: string | null;
  apos_dia_25: boolean;
  os: string | null;
  orcamento_itens: { ordem: number; quantidade: number; descricao: string; valor_unitario: number }[];
};

const mesSeguinte = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
};
const mesAnterior = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
};
/** Mês em que o orçamento entra no relatório. */
export const mesDoOrcamento = (data: string, aposDia25: boolean) => (aposDia25 ? mesSeguinte(data.slice(0, 7)) : data.slice(0, 7));

const NOME_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

async function relatorioOficina(mes: string): Promise<Relatorio> {
  const supabase = await criarClienteServidor();
  const { oficinaAliquota } = await lerConfig();
  const fimDoMes = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10);
  // Busca também o mês anterior, por causa dos orçamentos "após dia 25".
  const lista = await todas<OrcamentoOficina>((a, b) =>
    supabase
      .from("orcamentos")
      .select("numero, cliente, placa, data, modelo, situacao, nota_fiscal, apos_dia_25, os, orcamento_itens(ordem, quantidade, descricao, valor_unitario)")
      .gte("data", `${mesAnterior(mes)}-01`)
      .lte("data", fimDoMes)
      .neq("situacao", "cancelado")
      .order("numero")
      .range(a, b),
  );

  const doMes = lista.filter((o) => mesDoOrcamento(o.data, o.apos_dia_25) === mes && contaNaOficina(o.cliente, o.situacao));
  const ficamProProximo = lista.filter((o) => o.data.startsWith(mes) && o.apos_dia_25 && contaNaOficina(o.cliente, o.situacao));
  const ordemCliente = (c: ClienteOrcamento) => CLIENTES_ORCAMENTO.indexOf(c);
  const linhas = doMes
    .map((o) => {
      const bruto = centavos(o.orcamento_itens.reduce((s, i) => s + Number(i.quantidade) * Number(i.valor_unitario), 0));
      const imposto = centavos((bruto * oficinaAliquota) / 100);
      return { o, bruto, imposto, liquido: centavos(bruto - imposto) };
    })
    .sort((x, y) => ordemCliente(x.o.cliente) - ordemCliente(y.o.cliente) || x.o.numero - y.o.numero);

  const soma = (l: typeof linhas, k: "bruto" | "imposto" | "liquido") => centavos(l.reduce((s, x) => s + x[k], 0));
  const aliquota = `${String(oficinaAliquota).replace(".", ",")}%`;
  const [ano, m] = mes.split("-");

  return {
    titulo: "Relatório da oficina",
    filtro: `${NOME_MES[Number(m) - 1]} de ${ano}`,
    colunas: [
      { titulo: "Cliente", largura: 18 },
      { titulo: "Nº", tipo: "numero", largura: 7 },
      { titulo: "Pedido / Nota fiscal", largura: 18 },
      { titulo: "Após dia 25", largura: 11 },
      { titulo: "Observação (OS)", largura: 16 },
      { titulo: "Entrada", largura: 11 },
      { titulo: "Placa", tipo: "placa", largura: 12 },
      { titulo: "Modelo", largura: 14 },
      { titulo: "Situação", largura: 12 },
      { titulo: "Peça / descrição", largura: 40 },
      { titulo: "Valor orçamento", tipo: "dinheiro", largura: 15, valor: true },
      { titulo: `Nota fiscal ${aliquota}`, tipo: "dinheiro", largura: 14, valor: true },
      { titulo: "Valor líquido", tipo: "dinheiro", largura: 15, valor: true },
    ],
    linhas: linhas.map(({ o, bruto, imposto, liquido }) => [
      NOME_CLIENTE[o.cliente],
      o.numero,
      o.nota_fiscal ?? "",
      o.apos_dia_25 ? "Sim" : "",
      o.os ? `OS ${o.os}` : "",
      formatarDia(o.data),
      o.placa,
      o.modelo ?? "",
      NOME_SITUACAO_ORCAMENTO[o.situacao],
      [...o.orcamento_itens].sort((a, b) => a.ordem - b.ordem).map((i) => i.descricao).join(" + "),
      bruto,
      imposto,
      liquido,
    ]),
    resumo: [
      { rotulo: "Valor bruto", valor: `${linhas.length} orçamento(s)`, dinheiro: formatarDinheiro(soma(linhas, "bruto")) },
      { rotulo: `Nota fiscal (${aliquota})`, valor: "imposto", dinheiro: formatarDinheiro(soma(linhas, "imposto")) },
      { rotulo: "Valor líquido", valor: "bruto − imposto", dinheiro: formatarDinheiro(soma(linhas, "liquido")) },
      { rotulo: "Sem nota fiscal", valor: String(linhas.filter((x) => !x.o.nota_fiscal).length) },
      ...CLIENTES_ORCAMENTO.map((c) => linhas.filter((x) => x.o.cliente === c))
        .filter((g) => g.length > 0)
        .map((g) => ({ rotulo: NOME_CLIENTE[g[0].o.cliente], valor: `${g.length} orçamento(s)`, dinheiro: formatarDinheiro(soma(g, "bruto")) })),
      ...(ficamProProximo.length
        ? [{ rotulo: "Ficam para o mês seguinte (após dia 25)", valor: String(ficamProProximo.length) }]
        : []),
    ],
  };
}

// ---------------------------------------------------------------------------
// 4. Retiradas programadas no período
// ---------------------------------------------------------------------------

type Agendamento = {
  data: string;
  hora: string | null;
  hora_texto: string | null;
  retira: string | null;
  situacao: "agendado" | "nao_retirado" | "retirado" | "cancelado";
  retirado_em: string | null;
  historico: string | null;
  observacoes: string | null;
  estadias: { veiculos: { placa: string; modelo: string | null } | null } | null;
};

const NOME_RETIRADA: Record<Agendamento["situacao"], string> = {
  agendado: "Aguardando",
  nao_retirado: "Não retirou",
  retirado: "Retirado",
  cancelado: "Cancelado",
};

async function retiradas(de: string, ate: string): Promise<Relatorio> {
  const supabase = await criarClienteServidor();
  const lista = await todas<Agendamento>((a, b) =>
    supabase
      .from("agendamentos")
      .select("data, hora, hora_texto, retira, situacao, retirado_em, historico, observacoes, estadias(veiculos(placa, modelo))")
      .eq("tipo", "retirada")
      .gte("data", de)
      .lte("data", ate)
      .order("data")
      .order("hora", { nullsFirst: false })
      .order("id")
      .range(a, b),
  );

  const conta = (s: Agendamento["situacao"]) => lista.filter((x) => x.situacao === s).length;
  const retirados = lista.filter((x) => x.situacao === "retirado");
  const noDia = retirados.filter((x) => x.retirado_em && dataSP(new Date(x.retirado_em)) === x.data).length;
  const comHistorico = (texto: string) => lista.filter((x) => x.historico?.includes(texto)).length;

  return {
    titulo: "Retiradas",
    filtro: periodo(de, ate),
    colunas: [
      { titulo: "Data", largura: 11 },
      { titulo: "Horário", largura: 10 },
      { titulo: "Placa", tipo: "placa", largura: 12 },
      { titulo: "Modelo", largura: 14 },
      { titulo: "Quem retira", largura: 18 },
      { titulo: "Situação", largura: 12 },
      { titulo: "Retirado em", largura: 17 },
      { titulo: "Histórico", largura: 60 },
      { titulo: "Observações", largura: 30 },
    ],
    linhas: lista.map((x) => [
      formatarDia(x.data),
      mostrarHorario(x.hora, x.hora_texto),
      x.estadias?.veiculos?.placa ?? "",
      x.estadias?.veiculos?.modelo ?? "",
      x.retira ?? "",
      NOME_RETIRADA[x.situacao],
      x.retirado_em ? formatarDataHora(x.retirado_em) : "",
      (x.historico ?? "").replace(/\n/g, " | "),
      x.observacoes ?? "",
    ]),
    resumo: [
      { rotulo: "Programadas (sem canceladas)", valor: String(lista.length - conta("cancelado")) },
      { rotulo: "Retiradas", valor: `${retirados.length} (${noDia} no dia marcado)` },
      { rotulo: "Não retiraram", valor: String(conta("nao_retirado")) },
      { rotulo: "Aguardando", valor: String(conta("agendado")) },
      { rotulo: "Canceladas", valor: String(conta("cancelado")) },
      { rotulo: "Reagendadas", valor: String(comHistorico("reagendado de")) },
      { rotulo: "Placa trocada", valor: String(comHistorico("placa trocada")) },
    ],
  };
}
