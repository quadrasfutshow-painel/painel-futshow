import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import { formatarDataHora, formatarDia, formatarDinheiro } from "@/lib/datas";
import { normalizarPlaca } from "@/lib/placa";
import { NOME_CATEGORIA, NOME_SITUACAO_ORCAMENTO, type Categoria, type SituacaoOrcamento } from "@/lib/tipos";

// Histórico de alterações: lê a tabela "auditoria" (gravada pelo banco) e traduz em frases.

type Linha = Record<string, unknown>;
type Registro = {
  id: number;
  tabela: string;
  registro_id: string | null;
  acao: "INSERT" | "UPDATE" | "DELETE";
  usuario: string | null;
  quando: string;
  antes: Linha | null;
  depois: Linha | null;
};

export type ItemHistorico = { id: number; quando: string; quem: string; placa: string; area: string; texto: string };
export type Historico = { itens: ItemHistorico[]; total: number; cortado: boolean };

const LIMITE_LEITURA = 5000; // linhas lidas por consulta
const LIMITE_TELA = 300; // linhas mostradas

const AREA: Record<string, string> = {
  veiculos: "Veículo",
  estadias: "Pátio",
  estadia_diarias: "Diária",
  estadia_fotos: "Fotos",
  orcamentos: "Orçamento",
  orcamento_itens: "Orçamento",
  agendamentos: "Programação",
  configuracoes: "Configurações",
  perfis: "Usuários",
  fechamentos: "Financeiro",
  tarifas: "Configurações",
};

const txt = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const dinheiro = (v: unknown) => formatarDinheiro(Number(v ?? 0));
const dia = (v: unknown) => (v ? formatarDia(String(v).slice(0, 10)) : "");
const quandoISO = (v: unknown) => (v ? formatarDataHora(String(v)) : "");
const NOME_CONFIG: Record<string, string> = {
  carencia_dias: "Carência Seminovos (diárias)",
  seminovo_diaria: "Diária sugerida Seminovos (R$)",
  seminovo_checklist_entrada: "Checklist de entrada Seminovos (R$)",
  seminovo_recebimento: "Recebimento devolução Seminovos (R$)",
  seminovo_checklist_saida: "Checklist de saída Seminovos (R$)",
  seminovo_movimentacao: "Movimentação Seminovos (R$)",
  alerta_dias_patio: "Aviso de carro parado (dias)",
  zerokm_carencia: "Carência 0 KM (diárias)",
  zerokm_diaria: "Diária sugerida 0 KM (R$)",
  zerokm_checklist: "Checklist 0 KM (R$)",
  zerokm_lavagem: "Lavagem 0 KM (R$)",
  zerokm_combustivel: "Combustível 0 KM (R$)",
  zerokm_abastecimento: "Abastecimento 0 KM (R$)",
  zerokm_movimentacao: "Movimentação 0 KM (R$)",
  oficina_aliquota_nf: "Imposto da nota fiscal da oficina (%)",
  ultimo_backup: "Backup baixado",
};
const NOME_CAT_FECHAMENTO: Record<string, string> = { "0KM": " · 0 KM", SEMINOVO: " · Seminovos" };
const SITUACAO_RETIRADA: Record<string, string> = {
  agendado: "agendada",
  nao_retirado: "não retirou",
  retirado: "retirada",
  cancelado: "cancelada",
  feito: "feita",
};

function descrever(r: Registro): string {
  const a = r.antes ?? {};
  const d = r.depois ?? {};
  const mudou = (campo: string) => r.acao === "UPDATE" && JSON.stringify(a[campo]) !== JSON.stringify(d[campo]);

  switch (r.tabela) {
    case "veiculos":
      return r.acao === "INSERT" ? "Placa cadastrada" : "Cadastro da placa alterado";

    case "estadias": {
      if (r.acao === "INSERT")
        return `Entrada registrada · ${NOME_CATEGORIA[d.categoria as Categoria] ?? ""} · ${quandoISO(d.entrada_em)}${d.avaria ? " · com avaria" : ""}`;
      if (mudou("situacao")) {
        if (d.situacao === "no_patio") return "Entrada aprovada";
        if (d.situacao === "saiu") return `Saída registrada · ${quandoISO(d.saida_em)}${d.saida_como ? ` · ${txt(d.saida_como)}` : ""}`;
        if (d.situacao === "cancelada") return "Entrada cancelada";
      }
      const campos: string[] = [];
      if (mudou("entrada_em")) campos.push(`entrada ${quandoISO(a.entrada_em)} → ${quandoISO(d.entrada_em)}`);
      if (mudou("saida_em")) campos.push(`saída ${quandoISO(a.saida_em) || "—"} → ${quandoISO(d.saida_em) || "—"}`);
      if (mudou("categoria")) campos.push(`categoria → ${NOME_CATEGORIA[d.categoria as Categoria] ?? ""}`);
      if (mudou("avaria") || mudou("avaria_descricao")) campos.push("avaria");
      if (mudou("observacoes")) campos.push("observações");
      return campos.length ? `Estadia alterada: ${campos.join(", ")}` : "Estadia alterada";
    }

    case "estadia_diarias":
      if (r.acao === "DELETE") return `Diária removida (${dinheiro(a.valor)} desde ${dia(a.vigente_desde)})`;
      if (r.acao === "UPDATE") return `Diária alterada: ${dinheiro(a.valor)} → ${dinheiro(d.valor)} a partir de ${dia(d.vigente_desde)}`;
      return `Diária ${dinheiro(d.valor)} a partir de ${dia(d.vigente_desde)}`;

    case "estadia_fotos":
      return r.acao === "DELETE" ? "Foto removida" : "Foto adicionada";

    case "orcamentos": {
      if (r.acao === "INSERT") return `Orçamento${d.numero ? ` Nº ${txt(d.numero)}` : ""} criado${d.modelo ? ` · ${txt(d.modelo)}` : ""}`;
      if (mudou("situacao")) return `Orçamento: ${NOME_SITUACAO_ORCAMENTO[a.situacao as SituacaoOrcamento] ?? ""} → ${NOME_SITUACAO_ORCAMENTO[d.situacao as SituacaoOrcamento] ?? ""}`;
      if (mudou("nota_fiscal")) return d.nota_fiscal ? `Orçamento: nota fiscal ${txt(d.nota_fiscal)}` : "Orçamento: nota fiscal removida";
      return "Orçamento editado";
    }

    case "orcamento_itens": {
      const l = r.acao === "DELETE" ? a : d;
      const verbo = r.acao === "INSERT" ? "incluído" : r.acao === "DELETE" ? "removido" : "alterado";
      return `Item ${verbo}: ${txt(l.descricao)} · ${dinheiro(l.valor_unitario)}`;
    }

    case "agendamentos": {
      const nome = (d.tipo ?? a.tipo) === "servico" ? "Serviço" : "Retirada";
      if (r.acao === "DELETE") return `${nome}: programação de ${dia(a.data)} apagada`;
      if (r.acao === "INSERT")
        return `${nome} em ${dia(d.data)}${d.hora ? ` ${txt(d.hora).slice(0, 5)}` : ""}${d.retira ? ` · ${txt(d.retira)}` : ""}`;
      if (mudou("historico")) {
        const ultima = txt(d.historico).split("\n").pop() ?? "";
        return `${nome}: ${ultima.replace(/^[^:]*:\s*/, "")}`;
      }
      if (mudou("situacao")) return `${nome}: programação ${SITUACAO_RETIRADA[txt(d.situacao)] ?? txt(d.situacao)}`;
      return `${nome}: programação alterada`;
    }

    case "configuracoes":
      return r.acao === "INSERT"
        ? `${NOME_CONFIG[txt(d.chave)] ?? txt(d.chave)}: ${txt(d.valor)}`
        : `${NOME_CONFIG[txt(d.chave)] ?? txt(d.chave)}: ${txt(a.valor)} → ${txt(d.valor)}`;

    case "perfis": {
      const nome = txt(d.nome ?? a.nome);
      if (r.acao === "INSERT") return `Acesso criado: ${nome}`;
      if (mudou("ativo")) return `${d.ativo ? "Acesso reativado" : "Acesso desativado"}: ${nome}`;
      if (mudou("trocar_senha")) return d.trocar_senha ? `Senha provisória definida: ${nome}` : `Senha pessoal criada: ${nome}`;
      if (mudou("telas") || mudou("ver_valores") || mudou("nome")) return `Telas/permissões alteradas: ${nome}`;
      return `Perfil alterado: ${nome}`;
    }

    case "fechamentos": {
      const mes = txt(d.mes ?? a.mes).slice(0, 7) + (NOME_CAT_FECHAMENTO[txt(d.categoria ?? a.categoria)] ?? "");
      if (r.acao === "INSERT") return `Fechamento de ${mes} gerado · ${dinheiro(d.total)}`;
      if (r.acao === "DELETE") return `Fechamento de ${mes} refeito`;
      if (mudou("situacao") && d.situacao === "enviado") return `Fechamento de ${mes} marcado como enviado`;
      return `Fechamento de ${mes} atualizado · ${dinheiro(d.total)}`;
    }

    default:
      return `${r.acao === "INSERT" ? "Criado" : r.acao === "DELETE" ? "Removido" : "Alterado"} em ${r.tabela}`;
  }
}

/** Lê o histórico entre duas datas (AAAA-MM-DD), opcionalmente só de uma placa. */
export async function lerHistorico(de: string, ate: string, placaFiltro: string): Promise<Historico> {
  const supabase = await criarClienteServidor();
  const inicio = new Date(`${de}T00:00:00-03:00`).toISOString();
  const fim = new Date(new Date(`${ate}T00:00:00-03:00`).getTime() + 86_400_000).toISOString();

  const registros: Registro[] = [];
  for (let pagina = 0; registros.length < LIMITE_LEITURA; pagina++) {
    const { data, error } = await supabase
      .from("auditoria")
      .select("id, tabela, registro_id, acao, usuario, quando, antes, depois")
      .neq("tabela", "fechamento_itens") // uma linha por carro: muito detalhe, o fechamento já aparece
      .gte("quando", inicio)
      .lt("quando", fim)
      .order("id", { ascending: false })
      .range(pagina * 1000, pagina * 1000 + 999);
    if (error) throw new Error("Não foi possível carregar o histórico.");
    registros.push(...((data ?? []) as Registro[]));
    if (!data || data.length < 1000) break;
  }

  // Descobre a placa de cada registro (pelo id da estadia, do orçamento ou do veículo).
  const campo = (r: Registro, nome: string) => txt((r.depois ?? r.antes ?? {})[nome]);
  const orcamentoIds = new Set<string>();
  const estadiaIds = new Set<string>();
  const veiculoIds = new Set<string>();
  for (const r of registros) {
    if (r.tabela === "orcamento_itens") orcamentoIds.add(campo(r, "orcamento_id"));
    if (r.tabela === "orcamentos") estadiaIds.add(campo(r, "estadia_id"));
    if (["estadia_diarias", "estadia_fotos", "agendamentos"].includes(r.tabela)) estadiaIds.add(campo(r, "estadia_id"));
    if (r.tabela === "estadias") {
      estadiaIds.add(txt(r.registro_id));
      veiculoIds.add(campo(r, "veiculo_id"));
    }
    if (r.tabela === "veiculos") veiculoIds.add(txt(r.registro_id));
  }

  const lote = async <T,>(ids: Set<string>, buscar: (lista: string[]) => PromiseLike<{ data: T[] | null }>) => {
    const lista = [...ids].filter(Boolean);
    const saida: T[] = [];
    for (let i = 0; i < lista.length; i += 200) saida.push(...((await buscar(lista.slice(i, i + 200))).data ?? []));
    return saida;
  };

  const orcs = await lote(orcamentoIds, (l) => supabase.from("orcamentos").select("id, estadia_id, placa").in("id", l));
  for (const o of orcs) estadiaIds.add(txt(o.estadia_id));
  const [ests, veics, perfis] = await Promise.all([
    lote(estadiaIds, (l) => supabase.from("estadias").select("id, veiculo_id").in("id", l)),
    lote(veiculoIds, (l) => supabase.from("veiculos").select("id, placa").in("id", l)),
    supabase.from("perfis").select("id, nome, login"),
  ]);
  const faltamVeiculos = new Set(ests.map((e) => txt(e.veiculo_id)).filter((v) => !veics.some((x) => x.id === v)));
  const veicsExtra = await lote(faltamVeiculos, (l) => supabase.from("veiculos").select("id, placa").in("id", l));

  const placaDoVeiculo = new Map([...veics, ...veicsExtra].map((v) => [txt(v.id), txt(v.placa)]));
  const placaDaEstadia = new Map(ests.map((e) => [txt(e.id), placaDoVeiculo.get(txt(e.veiculo_id)) ?? ""]));
  const placaDoOrcamento = new Map(orcs.map((o) => [txt(o.id), txt(o.placa) || (placaDaEstadia.get(txt(o.estadia_id)) ?? "")]));
  const nomes = new Map((perfis.data ?? []).map((p) => [txt(p.id), txt(p.nome || p.login)]));

  const placaDe = (r: Registro): string => {
    if (r.tabela === "veiculos") return placaDoVeiculo.get(txt(r.registro_id)) ?? campo(r, "placa");
    if (r.tabela === "estadias") return placaDaEstadia.get(txt(r.registro_id)) ?? "";
    if (r.tabela === "orcamento_itens") return placaDoOrcamento.get(campo(r, "orcamento_id")) ?? "";
    if (r.tabela === "orcamentos" && campo(r, "placa")) return campo(r, "placa");
    if (["orcamentos", "estadia_diarias", "estadia_fotos", "agendamentos"].includes(r.tabela))
      return placaDaEstadia.get(campo(r, "estadia_id")) ?? "";
    return "";
  };

  const alvo = normalizarPlaca(placaFiltro);
  const itens = registros
    .map((r) => ({
      id: r.id,
      quando: r.quando,
      quem: r.usuario ? (nomes.get(r.usuario) ?? "usuário removido") : "sistema",
      placa: placaDe(r),
      area: AREA[r.tabela] ?? r.tabela,
      texto: descrever(r),
    }))
    .filter((i) => !alvo || i.placa === alvo);

  return {
    itens: itens.slice(0, LIMITE_TELA),
    total: itens.length,
    cortado: itens.length > LIMITE_TELA || registros.length >= LIMITE_LEITURA,
  };
}
