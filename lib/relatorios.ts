import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP, diasNoPatio, formatarDataHora, formatarDia, formatarDinheiro } from "@/lib/datas";
import { centavos } from "@/lib/diarias";
import { lerConfig } from "@/lib/config";
import { NOME_CATEGORIA, NOME_SITUACAO_ORCAMENTO, type Categoria, type SituacaoOrcamento } from "@/lib/tipos";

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
  { chave: "orcamentos", nome: "Orçamentos" },
  { chave: "retiradas", nome: "Retiradas" },
] as const;
export type TipoRelatorio = (typeof TIPOS)[number]["chave"];

export type Filtro = { tipo: TipoRelatorio; data: string; de: string; ate: string; erro?: string };

const DIA = 86_400_000;
const somarDias = (dia: string, n: number) =>
  new Date(Date.parse(`${dia}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10);
const inicioISO = (dia: string) => new Date(`${dia}T00:00:00-03:00`).toISOString();
const diaValido = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));

/** Lê o filtro do endereço (?r=...&data=...&de=...&ate=...), com padrões seguros. */
export function lerFiltro(p: Record<string, string | string[] | undefined>): Filtro {
  const hoje = dataSP();
  const tipo = (TIPOS.find((t) => t.chave === p.r)?.chave ?? "patio") as TipoRelatorio;
  let data = diaValido(p.data) ? p.data : hoje;
  if (data > hoje) data = hoje;
  let de = diaValido(p.de) ? p.de : `${hoje.slice(0, 8)}01`;
  let ate = diaValido(p.ate) ? p.ate : hoje;
  let erro: string | undefined;
  if (de > ate) [de, ate] = [ate, de];
  if ((Date.parse(ate) - Date.parse(de)) / DIA > 366) {
    erro = "Período maior que 1 ano: mostrando só os 366 dias a partir do início.";
    ate = somarDias(de, 366);
  }
  return { tipo, data, de, ate, erro };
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
  data: string;
  modelo: string | null;
  situacao: SituacaoOrcamento;
  aprovado_em: string | null;
  concluido_em: string | null;
  pago_em: string | null;
  estadias: { veiculos: { placa: string } | null } | null;
  orcamento_itens: { quantidade: number; valor_unitario: number }[];
};

const NOME_CURTO_ORCAMENTO: Record<SituacaoOrcamento, string> = { ...NOME_SITUACAO_ORCAMENTO, concluido: "Concluído" };
const diaDe = (iso: string | null) => (iso ? formatarDia(dataSP(new Date(iso))) : "");

async function orcamentos(de: string, ate: string): Promise<Relatorio> {
  const supabase = await criarClienteServidor();
  const lista = await todas<OrcamentoRel>((a, b) =>
    supabase
      .from("orcamentos")
      .select("data, modelo, situacao, aprovado_em, concluido_em, pago_em, estadias(veiculos(placa)), orcamento_itens(quantidade, valor_unitario)")
      .gte("data", de)
      .lte("data", ate)
      .order("data")
      .order("id")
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
  const ordem: SituacaoOrcamento[] = ["aberto", "aprovado", "concluido", "pago", "cancelado"];
  const validos = comTotal.filter((x) => x.o.situacao !== "cancelado");

  return {
    titulo: "Orçamentos",
    filtro: periodo(de, ate),
    colunas: [
      { titulo: "Data", largura: 11 },
      { titulo: "Placa", tipo: "placa", largura: 12 },
      { titulo: "Modelo", largura: 22 },
      { titulo: "Situação", largura: 14 },
      { titulo: "Valor", tipo: "dinheiro", largura: 14, valor: true },
      { titulo: "Aprovado em", largura: 12 },
      { titulo: "Concluído em", largura: 12 },
      { titulo: "Pago em", largura: 12 },
    ],
    linhas: comTotal.map(({ o, total }) => [
      formatarDia(o.data),
      o.estadias?.veiculos?.placa ?? "",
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
// 4. Retiradas programadas no período
// ---------------------------------------------------------------------------

type Agendamento = {
  data: string;
  hora: string | null;
  retira: string | null;
  preparo: boolean;
  preparo_feito_em: string | null;
  situacao: "agendado" | "nao_retirado" | "retirado" | "cancelado";
  retirado_em: string | null;
  historico: string | null;
  observacoes: string | null;
  estadias: { veiculos: { placa: string } | null } | null;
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
      .select("data, hora, retira, preparo, preparo_feito_em, situacao, retirado_em, historico, observacoes, estadias(veiculos(placa))")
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
      { titulo: "Hora", largura: 7 },
      { titulo: "Placa", tipo: "placa", largura: 12 },
      { titulo: "Quem retira", largura: 18 },
      { titulo: "Situação", largura: 12 },
      { titulo: "Retirado em", largura: 17 },
      { titulo: "Preparo", largura: 10 },
      { titulo: "Histórico", largura: 60 },
      { titulo: "Observações", largura: 30 },
    ],
    linhas: lista.map((x) => [
      formatarDia(x.data),
      x.hora ? x.hora.slice(0, 5) : "",
      x.estadias?.veiculos?.placa ?? "",
      x.retira ?? "",
      NOME_RETIRADA[x.situacao],
      x.retirado_em ? formatarDataHora(x.retirado_em) : "",
      x.preparo ? (x.preparo_feito_em ? "Feito" : "Pendente") : "",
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
