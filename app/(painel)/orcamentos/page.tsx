import { exigirTela } from "@/lib/acesso";
import { FiltroPlaca } from "../filtro-placa";
import Link from "next/link";
import { Plus } from "lucide-react";
import { criarClienteServidor } from "@/lib/supabase/server";
import { formatarDia, formatarDinheiro } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import {
  CLIENTES_ORCAMENTO,
  COR_SITUACAO_ORCAMENTO,
  NOME_CLIENTE,
  NOME_SITUACAO_ORCAMENTO,
  SITUACOES_ORCAMENTO,
  type ClienteOrcamento,
  type SituacaoOrcamento,
} from "@/lib/tipos";

type Linha = {
  id: string;
  numero: number;
  cliente: ClienteOrcamento;
  placa: string;
  data: string;
  situacao: SituacaoOrcamento;
  modelo: string | null;
  nota_fiscal: string | null;
  apos_dia_25: boolean;
};

type FiltroSituacao = SituacaoOrcamento | "andamento" | "todos";
type FiltroNota = "com" | "sem" | null;

const FILTROS_NOTA: { valor: FiltroNota; nome: string }[] = [
  { valor: null, nome: "Com e sem nota" },
  { valor: "com", nome: "Com nota" },
  { valor: "sem", nome: "Sem nota" },
];

// "Em andamento" = tudo que ainda não foi pago nem cancelado.
const FILTROS: { valor: FiltroSituacao; nome: string }[] = [
  { valor: "andamento", nome: "Em andamento" },
  ...SITUACOES_ORCAMENTO.map((s) => ({ valor: s, nome: NOME_SITUACAO_ORCAMENTO[s] })),
  { valor: "todos", nome: "Todos" },
];

export default async function Orcamentos({ searchParams }: PageProps<"/orcamentos">) {
  const acesso = await exigirTela("orcamentos");
  void acesso;
  const { situacao, cliente, nota } = await searchParams;
  const filtro: FiltroSituacao = FILTROS.some((f) => f.valor === situacao) ? (situacao as FiltroSituacao) : "andamento";
  const filtroCliente = CLIENTES_ORCAMENTO.includes(cliente as ClienteOrcamento) ? (cliente as ClienteOrcamento) : null;
  const filtroNota: FiltroNota = nota === "com" || nota === "sem" ? nota : null;
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("orcamentos")
    .select("id, numero, cliente, placa, data, situacao, modelo, nota_fiscal, apos_dia_25")
    .order("numero", { ascending: false })
    .limit(300);
  if (filtro === "andamento") consulta = consulta.not("situacao", "in", "(pago,cancelado)");
  else if (filtro !== "todos") consulta = consulta.eq("situacao", filtro);
  if (filtroCliente) consulta = consulta.eq("cliente", filtroCliente);
  if (filtroNota === "com") consulta = consulta.not("nota_fiscal", "is", null).neq("nota_fiscal", "");
  if (filtroNota === "sem") consulta = consulta.or("nota_fiscal.is.null,nota_fiscal.eq.");
  const { data } = await consulta;
  const lista = (data ?? []) as unknown as Linha[];

  const totais = new Map<string, number>();
  if (lista.length > 0) {
    const { data: t } = await supabase
      .from("orcamento_totais")
      .select("orcamento_id, total")
      .in("orcamento_id", lista.map((o) => o.id));
    t?.forEach((x) => totais.set(x.orcamento_id as string, Number(x.total)));
  }
  const soma = lista.reduce((s, o) => s + (totais.get(o.id) ?? 0), 0);
  const url = (s: FiltroSituacao, c: ClienteOrcamento | null, n: FiltroNota = filtroNota) =>
    `/orcamentos?situacao=${s}${c ? `&cliente=${c}` : ""}${n ? `&nota=${n}` : ""}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-xl border border-borda bg-painel p-1">
          {FILTROS.map((f) => (
            <Link
              key={f.valor}
              href={url(f.valor, filtroCliente)}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                filtro === f.valor ? "bg-marca font-semibold text-black" : "text-zinc-300 hover:bg-painel-2"
              }`}
            >
              {f.nome}
            </Link>
          ))}
        </div>
        <Link
          href="/orcamentos/novo"
          className="ml-auto inline-flex items-center gap-2 rounded-lg bg-marca px-4 py-2.5 font-semibold text-black hover:bg-marca-forte"
        >
          <Plus size={18} /> Novo orçamento
        </Link>
      </div>

      <div className="flex flex-wrap gap-1">
        {[null, ...CLIENTES_ORCAMENTO].map((c) => (
          <Link
            key={c ?? "todos"}
            href={url(filtro, c)}
            className={`rounded-full border px-3 py-1 text-xs ${
              filtroCliente === c ? "border-marca bg-marca/15 text-marca" : "border-borda text-suave hover:border-marca"
            }`}
          >
            {c ? NOME_CLIENTE[c] : "Todos os clientes"}
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap gap-1">
        {FILTROS_NOTA.map((f) => (
          <Link
            key={f.valor ?? "todas"}
            href={url(filtro, filtroCliente, f.valor)}
            className={`rounded-full border px-3 py-1 text-xs ${
              filtroNota === f.valor ? "border-marca bg-marca/15 text-marca" : "border-borda text-suave hover:border-marca"
            }`}
          >
            {f.nome}
          </Link>
        ))}
      </div>

      {lista.length === 0 ? (
        <p className="rounded-2xl border border-borda bg-painel p-6 text-sm text-suave">Nenhum orçamento nesse filtro.</p>
      ) : (
        <>
          <FiltroPlaca alvo="lista-orcamentos" total={lista.length} />
          <ul id="lista-orcamentos" className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-painel">
            {lista.map((o) => (
              <li key={o.id} data-placa={o.placa}>
                <Link
                  href={`/orcamentos/${o.id}`}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-painel-2"
                >
                  <span className="w-12 text-sm font-semibold text-suave">Nº {o.numero}</span>
                  <span className="w-20 text-sm text-suave">{formatarDia(o.data)}</span>
                  <span className="font-bold tracking-wider">{formatarPlaca(o.placa)}</span>
                  <span className="text-sm text-suave">{NOME_CLIENTE[o.cliente]}</span>
                  {o.modelo && <span className="text-sm text-suave">· {o.modelo}</span>}
                  <span className="ml-auto flex items-center gap-3">
                    <span className={`text-xs ${o.nota_fiscal?.trim() ? "text-suave" : "text-yellow-400"}`}>
                      {o.nota_fiscal?.trim() || "sem nota"}
                      {o.apos_dia_25 ? " · após 25" : ""}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs ${COR_SITUACAO_ORCAMENTO[o.situacao]}`}>
                      {NOME_SITUACAO_ORCAMENTO[o.situacao]}
                    </span>
                    <span className="w-28 text-right font-semibold">{formatarDinheiro(totais.get(o.id) ?? 0)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-right text-sm text-suave">
            Total da lista: <span className="font-semibold text-texto">{formatarDinheiro(soma)}</span>
            {lista.length === 300 ? " (mostrando os 300 mais recentes)" : ""}
          </p>
        </>
      )}
    </div>
  );
}
