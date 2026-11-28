import { exigirTela } from "@/lib/acesso";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Printer } from "lucide-react";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP, formatarDia } from "@/lib/datas";
import { veiculosNoPatio } from "../orcamentos/veiculos-no-patio";
import { Agenda, type Agendamento } from "./agenda";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const somarDias = (dia: string, n: number) =>
  new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const diaDaSemana = (dia: string) => DIAS[new Date(`${dia}T12:00:00Z`).getUTCDay()];

const CAMPOS =
  "id, estadia_id, data, hora, retira, preparo, preparo_feito_em, observacoes, historico, situacao, estadias(categoria, veiculos(placa))";

type Linha = {
  id: string;
  estadia_id: string;
  data: string;
  hora: string | null;
  retira: string | null;
  preparo: boolean;
  preparo_feito_em: string | null;
  observacoes: string | null;
  historico: string | null;
  situacao: Agendamento["situacao"];
  estadias: { categoria: Agendamento["categoria"]; veiculos: { placa: string } | null } | null;
};

const paraAgendamento = (l: Linha): Agendamento => ({
  id: l.id,
  estadiaId: l.estadia_id,
  data: l.data,
  hora: l.hora ? l.hora.slice(0, 5) : null,
  retira: l.retira,
  preparo: l.preparo,
  preparoFeito: Boolean(l.preparo_feito_em),
  observacoes: l.observacoes,
  historico: l.historico,
  situacao: l.situacao,
  placa: l.estadias?.veiculos?.placa ?? "",
  categoria: l.estadias?.categoria ?? "SEMINOVO",
});

export default async function Programacoes({ searchParams }: PageProps<"/programacoes">) {
  const acesso = await exigirTela("programacoes");
  void acesso;
  const { data: pedida } = await searchParams;
  const hoje = dataSP();
  const dia = typeof pedida === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pedida) ? pedida : hoje;
  const amanha = somarDias(hoje, 1);
  const supabase = await criarClienteServidor();

  const [doDia, pendentes, preparo, abertos, nomes, veiculos] = await Promise.all([
    supabase.from("agendamentos").select(CAMPOS).eq("data", dia).order("hora", { nullsFirst: false }),
    supabase.from("agendamentos").select(CAMPOS).in("situacao", ["agendado", "nao_retirado"]).lt("data", hoje).order("data"),
    supabase
      .from("agendamentos")
      .select(CAMPOS)
      .eq("situacao", "agendado")
      .eq("preparo", true)
      .gte("data", hoje)
      .lte("data", amanha)
      .order("data")
      .order("hora", { nullsFirst: false }),
    supabase.from("agendamentos").select("estadia_id").in("situacao", ["agendado", "nao_retirado"]),
    supabase.from("agendamentos").select("retira").not("retira", "is", null).order("criado_em", { ascending: false }).limit(500),
    veiculosNoPatio(),
  ]);

  if (doDia.error?.code === "42P01" || doDia.error?.message?.includes("agendamentos")) {
    return (
      <p className="rounded-2xl border border-marca/40 bg-marca/10 p-6 text-sm text-marca">
        A tabela de agendamentos ainda não existe. Rode o script{" "}
        <code>supabase/migrations/20261128020000_agendamentos.sql</code> no SQL Editor do Supabase.
      </p>
    );
  }

  const comAgendamento = new Set((abertos.data ?? []).map((a) => a.estadia_id as string));
  const sugestoes = [...new Set((nomes.data ?? []).map((n) => String(n.retira)))].slice(0, 60);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-xl border border-borda bg-painel">
          <Link href={`/programacoes?data=${somarDias(dia, -1)}`} aria-label="Dia anterior" className="p-2.5 hover:text-marca">
            <ChevronLeft size={20} />
          </Link>
          <span className="w-44 text-center font-semibold">
            {dia === hoje ? "Hoje" : dia === amanha ? "Amanhã" : diaDaSemana(dia)} · {formatarDia(dia).slice(0, 5)}
          </span>
          <Link href={`/programacoes?data=${somarDias(dia, 1)}`} aria-label="Próximo dia" className="p-2.5 hover:text-marca">
            <ChevronRight size={20} />
          </Link>
        </div>
        {dia !== hoje && (
          <Link href="/programacoes" className="text-sm text-marca hover:underline">
            Voltar para hoje
          </Link>
        )}
        <a
          href={`/impressao/agenda?data=${dia}`}
          target="_blank"
          rel="noopener"
          className="ml-auto inline-flex items-center gap-2 rounded-lg border border-borda px-3 py-2 text-sm hover:border-marca"
        >
          <Printer size={16} /> Imprimir agenda
        </a>
      </div>

      <Agenda
        dia={dia}
        hoje={hoje}
        agendamentos={((doDia.data ?? []) as unknown as Linha[]).map(paraAgendamento)}
        pendentes={((pendentes.data ?? []) as unknown as Linha[]).map(paraAgendamento)}
        preparo={((preparo.data ?? []) as unknown as Linha[]).map(paraAgendamento)}
        veiculos={veiculos.map((v) => ({ ...v, agendado: comAgendamento.has(v.estadiaId) }))}
        sugestoes={sugestoes}
      />
    </div>
  );
}
