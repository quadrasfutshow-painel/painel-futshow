import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  calcularMes,
  calcularMes0km,
  centavos,
  limitesDoMes,
  somaServicos,
  type Servicos0km,
  type Trecho,
} from "@/lib/diarias";
import { dataSP } from "@/lib/datas";
import { lerConfig, servicos0km } from "@/lib/config";
import type { Categoria } from "@/lib/tipos";

// 0 KM e Seminovos têm regras de cobrança diferentes e fechamentos separados.
export const CATEGORIAS_FINANCEIRO: Categoria[] = ["0KM", "SEMINOVO"];

export type LinhaFechamento = {
  estadiaId: string;
  placa: string;
  categoria: Categoria;
  entrada: string; // AAAA-MM-DD
  saida: string | null;
  inicio: string; // período cobrado no mês
  fim: string;
  diasNoMes: number; // 0 KM: quantidade de diárias (noites); Seminovos: dias no pátio no mês
  diasCarencia: number;
  diasCobrados: number;
  diaria: number | null;
  descontoCarencia: number; // 0 KM: carência × diária (como na medição do cliente)
  valorDiarias: number;
  servicos: Servicos0km | null; // 0 KM que saiu no mês
  total: number;
  trechos: Trecho[];
  semValor: number;
};

export type ResumoMes = {
  mes: string; // AAAA-MM
  categoria: Categoria;
  linhas: LinhaFechamento[];
  total: number;
  totalDiarias: number;
  totalServicos: number;
  diasCobrados: number;
  veiculos: number;
  saidas: number; // linhas de carros que saíram no mês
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

export function categoriaValida(c: unknown): c is Categoria {
  return c === "0KM" || c === "SEMINOVO";
}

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

function totalizar(mes: string, categoria: Categoria, linhas: LinhaFechamento[], emAndamento: boolean, ate: string): ResumoMes {
  linhas.sort((a, b) => a.placa.localeCompare(b.placa) || a.entrada.localeCompare(b.entrada));
  return {
    mes,
    categoria,
    linhas,
    total: centavos(linhas.reduce((s, l) => s + l.total, 0)),
    totalDiarias: centavos(linhas.reduce((s, l) => s + l.valorDiarias, 0)),
    totalServicos: centavos(linhas.reduce((s, l) => s + somaServicos(l.servicos), 0)),
    diasCobrados: linhas.reduce((s, l) => s + l.diasCobrados, 0),
    veiculos: new Set(linhas.map((l) => l.placa)).size,
    saidas: linhas.filter((l) => l.servicos !== null || (l.saida !== null && l.saida <= limitesDoMes(mes).fim)).length,
    emAndamento,
    ate,
  };
}

/** Calcula, ao vivo, a cobrança de todos os carros da categoria que estiveram no pátio no mês. */
export async function calcularResumoDoMes(mes: string, categoria: Categoria): Promise<ResumoMes> {
  const supabase = await criarClienteServidor();
  const { inicio, fim } = limitesDoMes(mes);
  const hoje = dataSP();
  const emAndamento = mes === hoje.slice(0, 7);
  const ate = emAndamento ? hoje : fim;
  const config = await lerConfig();

  // Estadias aprovadas que encostam no mês (em páginas de 1000, por segurança).
  const proximoMes = new Date(`${fim}T00:00:00-03:00`).getTime() + 86_400_000;
  const estadias: EstadiaBanco[] = [];
  for (let pagina = 0; ; pagina++) {
    const { data, error } = await supabase
      .from("estadias")
      .select("id, categoria, entrada_em, saida_em, veiculos(placa), estadia_diarias(valor, vigente_desde)")
      .eq("categoria", categoria)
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
    const diarias = e.estadia_diarias.map((d) => ({ valor: Number(d.valor), desde: d.vigente_desde }));
    const base = { estadiaId: e.id, placa: e.veiculos?.placa ?? "", categoria: e.categoria, entrada, saida };

    if (categoria === "0KM") {
      const r = calcularMes0km({ entrada, saida, diarias }, mes, {
        carencia: config.km0Carencia,
        servicos: servicos0km(config),
        ate,
      });
      if (!r) continue;
      linhas.push({
        ...base,
        inicio: r.inicio,
        fim: r.fim,
        diasNoMes: r.qtdDiarias,
        diasCarencia: r.carencia,
        diasCobrados: Math.max(0, r.qtdDiarias - r.carencia),
        diaria: r.diaria,
        descontoCarencia: r.descontoCarencia,
        valorDiarias: r.valorDiarias,
        servicos: r.servicos,
        total: r.total,
        trechos: r.trechos,
        semValor: r.semValor,
      });
    } else {
      const r = calcularMes({ entrada, saida, diarias }, mes, { carencia: config.carencia, ate });
      if (r.diasNoMes === 0) continue;
      linhas.push({
        ...base,
        inicio: entrada > inicio ? entrada : inicio,
        fim: saida && saida < ate ? saida : ate,
        diasNoMes: r.diasNoMes,
        diasCarencia: r.diasCarencia,
        diasCobrados: r.diasCobrados,
        diaria: r.trechos.length ? r.trechos[r.trechos.length - 1].valor : null,
        descontoCarencia: 0,
        valorDiarias: r.total,
        servicos: null,
        total: r.total,
        trechos: r.trechos,
        semValor: r.semValor,
      });
    }
  }

  return totalizar(mes, categoria, linhas, emAndamento, ate);
}

/** Total das duas categorias (Dashboard). */
export async function totalDoMes(mes: string): Promise<{ total: number; veiculos: number }> {
  const resumos = await Promise.all(CATEGORIAS_FINANCEIRO.map((c) => calcularResumoDoMes(mes, c)));
  return {
    total: centavos(resumos.reduce((s, r) => s + r.total, 0)),
    veiculos: resumos.reduce((s, r) => s + r.veiculos, 0),
  };
}

type Detalhe = {
  trechos?: Trecho[];
  semValor?: number;
  inicio?: string;
  fim?: string;
  diaria?: number | null;
  descontoCarencia?: number;
  valorDiarias?: number;
  servicos?: Servicos0km | null;
};

export function detalheDaLinha(l: LinhaFechamento): Detalhe {
  return {
    trechos: l.trechos,
    semValor: l.semValor,
    inicio: l.inicio,
    fim: l.fim,
    diaria: l.diaria,
    descontoCarencia: l.descontoCarencia,
    valorDiarias: l.valorDiarias,
    servicos: l.servicos,
  };
}

/** Fechamento já gerado (com a "foto" dos valores), se existir. */
export async function lerFechamento(
  mes: string,
  categoria: Categoria,
): Promise<{ fechamento: Fechamento; resumo: ResumoMes } | null> {
  const supabase = await criarClienteServidor();
  const { data: f } = await supabase
    .from("fechamentos")
    .select("id, situacao, total, gerado_em, gerado_por, enviado_em, enviado_por")
    .eq("mes", `${mes}-01`)
    .eq("categoria", categoria)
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

  const { inicio: inicioMes, fim: fimMes } = limitesDoMes(mes);
  const linhas: LinhaFechamento[] = (itens ?? []).map((i) => {
    const d = (i.detalhe ?? {}) as Detalhe;
    const entrada = i.entrada as string;
    const saida = i.saida as string | null;
    const trechos = d.trechos ?? [];
    const total = Number(i.valor_total);
    return {
      estadiaId: i.estadia_id as string,
      placa: i.placa as string,
      categoria: i.categoria as Categoria,
      entrada,
      saida,
      inicio: d.inicio ?? (entrada > inicioMes ? entrada : inicioMes),
      fim: d.fim ?? (saida && saida < fimMes ? saida : fimMes),
      diasNoMes: i.dias_no_mes as number,
      diasCarencia: i.dias_carencia as number,
      diasCobrados: i.dias_cobrados as number,
      diaria: d.diaria ?? (trechos.length ? trechos[trechos.length - 1].valor : null),
      descontoCarencia: d.descontoCarencia ?? 0,
      valorDiarias: d.valorDiarias ?? total,
      servicos: d.servicos ?? null,
      total,
      trechos,
      semValor: d.semValor ?? 0,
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
    resumo: { ...totalizar(mes, categoria, linhas, false, fimMes), total: Number(f.total) },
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
