import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import { calcularMes, centavos, limitesDoMes, type Trecho } from "@/lib/diarias";
import { dataSP } from "@/lib/datas";
import type { Categoria } from "@/lib/tipos";

export type LinhaFechamento = {
  estadiaId: string;
  placa: string;
  categoria: Categoria;
  entrada: string; // AAAA-MM-DD
  saida: string | null;
  diasNoMes: number;
  diasCarencia: number;
  diasCobrados: number;
  total: number;
  trechos: Trecho[];
  semValor: number;
};

export type ResumoMes = {
  mes: string; // AAAA-MM
  linhas: LinhaFechamento[];
  total: number;
  diasCobrados: number;
  veiculos: number;
  emAndamento: boolean; // mês atual: valores até hoje (previsão)
  ate: string; // último dia considerado
};

export type Fechamento = {
  id: string;
  situacao: "gerado" | "enviado";
  total: number;
  geradoEm: string;
  geradoPor: string;
  enviadoEm: string | null;
  enviadoPor: string;
};

export function mesAtual(): string {
  return dataSP().slice(0, 7);
}

export function mesValido(mes: unknown): mes is string {
  return typeof mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes);
}

const NOMES_MES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
export function nomeDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${NOMES_MES[m - 1]}/${a}`;
}

export function mesAnterior(mes: string, n = 1): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 - n, 1));
  return d.toISOString().slice(0, 7);
}

type EstadiaBanco = {
  id: string;
  categoria: Categoria;
  entrada_em: string;
  saida_em: string | null;
  veiculos: { placa: string } | null;
  estadia_diarias: { valor: number; vigente_desde: string }[];
};

/** Calcula, ao vivo, as diárias de todos os carros que estiveram no pátio no mês. */
export async function calcularResumoDoMes(mes: string): Promise<ResumoMes> {
  const supabase = await criarClienteServidor();
  const { inicio, fim } = limitesDoMes(mes);
  const hoje = dataSP();
  const emAndamento = mes === hoje.slice(0, 7);
  const ate = emAndamento ? hoje : fim;

  const { data: conf } = await supabase.from("configuracoes").select("valor").eq("chave", "carencia_dias").maybeSingle();
  const carencia = Number(conf?.valor ?? 3);

  // Estadias aprovadas que encostam no mês (em páginas de 1000, por segurança).
  const proximoMes = new Date(`${fim}T00:00:00-03:00`).getTime() + 86_400_000;
  const estadias: EstadiaBanco[] = [];
  for (let pagina = 0; ; pagina++) {
    const { data, error } = await supabase
      .from("estadias")
      .select("id, categoria, entrada_em, saida_em, veiculos(placa), estadia_diarias(valor, vigente_desde)")
      .in("situacao", ["no_patio", "saiu"])
      .lt("entrada_em", new Date(proximoMes).toISOString())
      .or(`saida_em.is.null,saida_em.gte.${new Date(`${inicio}T00:00:00-03:00`).toISOString()}`)
      .order("id")
      .range(pagina * 1000, pagina * 1000 + 999);
    if (error) throw new Error("Não foi possível carregar as estadias do mês.");
    estadias.push(...((data ?? []) as unknown as EstadiaBanco[]));
    if (!data || data.length < 1000) break;
  }

  const linhas: LinhaFechamento[] = [];
  for (const e of estadias) {
    const entrada = dataSP(new Date(e.entrada_em));
    const saida = e.saida_em ? dataSP(new Date(e.saida_em)) : null;
    const r = calcularMes(
      {
        entrada,
        saida,
        diarias: e.estadia_diarias.map((d) => ({ valor: Number(d.valor), desde: d.vigente_desde })),
      },
      mes,
      { carencia, ate },
    );
    if (r.diasNoMes === 0) continue;
    linhas.push({
      estadiaId: e.id,
      placa: e.veiculos?.placa ?? "",
      categoria: e.categoria,
      entrada,
      saida,
      ...r,
    });
  }

  linhas.sort((a, b) => a.placa.localeCompare(b.placa) || a.entrada.localeCompare(b.entrada));
  return {
    mes,
    linhas,
    total: centavos(linhas.reduce((s, l) => s + l.total, 0)),
    diasCobrados: linhas.reduce((s, l) => s + l.diasCobrados, 0),
    veiculos: new Set(linhas.map((l) => l.placa)).size,
    emAndamento,
    ate,
  };
}

/** Fechamento já gerado (com a "foto" dos valores), se existir. */
export async function lerFechamento(mes: string): Promise<{ fechamento: Fechamento; resumo: ResumoMes } | null> {
  const supabase = await criarClienteServidor();
  const { data: f } = await supabase
    .from("fechamentos")
    .select("id, situacao, total, gerado_em, gerado_por, enviado_em, enviado_por")
    .eq("mes", `${mes}-01`)
    .maybeSingle();
  if (!f) return null;

  const [{ data: itens }, { data: perfis }] = await Promise.all([
    supabase
      .from("fechamento_itens")
      .select("estadia_id, placa, categoria, entrada, saida, dias_no_mes, dias_carencia, dias_cobrados, valor_total, detalhe")
      .eq("fechamento_id", f.id)
      .order("placa")
      .range(0, 9999),
    supabase.from("perfis").select("id, nome"),
  ]);
  const nomes = new Map((perfis ?? []).map((p) => [p.id as string, (p.nome as string) ?? "usuário"]));
  const quem = (id: unknown) => (id ? (nomes.get(id as string) ?? "usuário") : "—");

  const linhas: LinhaFechamento[] = (itens ?? []).map((i) => {
    const detalhe = (i.detalhe ?? {}) as { trechos?: Trecho[]; semValor?: number };
    return {
      estadiaId: i.estadia_id as string,
      placa: i.placa as string,
      categoria: i.categoria as Categoria,
      entrada: i.entrada as string,
      saida: i.saida as string | null,
      diasNoMes: i.dias_no_mes as number,
      diasCarencia: i.dias_carencia as number,
      diasCobrados: i.dias_cobrados as number,
      total: Number(i.valor_total),
      trechos: detalhe.trechos ?? [],
      semValor: detalhe.semValor ?? 0,
    };
  });

  return {
    fechamento: {
      id: f.id as string,
      situacao: f.situacao as "gerado" | "enviado",
      total: Number(f.total),
      geradoEm: f.gerado_em as string,
      geradoPor: quem(f.gerado_por),
      enviadoEm: f.enviado_em as string | null,
      enviadoPor: quem(f.enviado_por),
    },
    resumo: {
      mes,
      linhas,
      total: Number(f.total),
      diasCobrados: linhas.reduce((s, l) => s + l.diasCobrados, 0),
      veiculos: new Set(linhas.map((l) => l.placa)).size,
      emAndamento: false,
      ate: limitesDoMes(mes).fim,
    },
  };
}

/** Orçamentos de oficina pagos no mês (cobrados no mesmo dia; fora do fechamento de diárias). */
export async function oficinaPagaNoMes(mes: string): Promise<{ quantidade: number; total: number }> {
  const supabase = await criarClienteServidor();
  const { inicio, fim } = limitesDoMes(mes);
  const proximo = new Date(new Date(`${fim}T00:00:00-03:00`).getTime() + 86_400_000).toISOString();
  const { data } = await supabase
    .from("orcamentos")
    .select("id, orcamento_itens(quantidade, valor_unitario)")
    .eq("situacao", "pago")
    .gte("pago_em", new Date(`${inicio}T00:00:00-03:00`).toISOString())
    .lt("pago_em", proximo);
  const lista = (data ?? []) as unknown as { orcamento_itens: { quantidade: number; valor_unitario: number }[] }[];
  return {
    quantidade: lista.length,
    total: centavos(
      lista.reduce(
        (s, o) => s + o.orcamento_itens.reduce((t, i) => t + Number(i.quantidade) * Number(i.valor_unitario), 0),
        0,
      ),
    ),
  };
}
