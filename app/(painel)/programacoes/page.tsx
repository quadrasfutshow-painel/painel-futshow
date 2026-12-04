import { exigirTela } from "@/lib/acesso";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Printer } from "lucide-react";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP, formatarDia } from "@/lib/datas";
import type { TipoProgramacao } from "@/lib/programacao";
import type { Categoria } from "@/lib/tipos";
import { Agenda } from "./agenda";
import { CAMPOS, paraProgramacoes } from "./dados";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const somarDias = (dia: string, n: number) =>
  new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const diaDaSemana = (dia: string) => DIAS[new Date(`${dia}T12:00:00Z`).getUTCDay()];

type NoPatio = { id: string; categoria: Categoria; veiculos: { placa: string; modelo: string | null } | null };

export default async function Programacoes({ searchParams }: PageProps<"/programacoes">) {
  await exigirTela("programacoes");
  const { data: pedida } = await searchParams;
  const hoje = dataSP();
  const dia = typeof pedida === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pedida) ? pedida : hoje;
  const amanha = somarDias(hoje, 1);
  const supabase = await criarClienteServidor();

  const [doDia, pendentes, abertos, nomes, patio] = await Promise.all([
    supabase.from("agendamentos").select(CAMPOS).eq("data", dia).order("hora", { nullsFirst: false }).order("criado_em"),
    supabase.from("agendamentos").select(CAMPOS).in("situacao", ["agendado", "nao_retirado"]).lt("data", hoje).order("data"),
    supabase.from("agendamentos").select("estadia_id, tipo").in("situacao", ["agendado", "nao_retirado"]),
    supabase.from("agendamentos").select("retira, tipo").not("retira", "is", null).order("criado_em", { ascending: false }).limit(500),
    supabase.from("estadias").select("id, categoria, veiculos(placa, modelo)").eq("situacao", "no_patio"),
  ]);

  if (doDia.error) {
    return (
      <p className="rounded-2xl border border-marca/40 bg-marca/10 p-6 text-sm text-marca">
        Não foi possível abrir as programações. Se acabou de atualizar o painel, rode o script{" "}
        <code>supabase/migrations/20261204010000_programacoes_blocos.sql</code> no SQL Editor do Supabase.
      </p>
    );
  }

  const ocupados = new Set((abertos.data ?? []).map((a) => `${a.tipo}:${a.estadia_id}`));
  const sugestoes = (tipo: TipoProgramacao) =>
    [...new Set((nomes.data ?? []).filter((n) => n.tipo === tipo).map((n) => String(n.retira)))].slice(0, 60);
  const veiculos = ((patio.data ?? []) as unknown as NoPatio[])
    .map((e) => ({
      estadiaId: e.id,
      placa: e.veiculos?.placa ?? "",
      modelo: e.veiculos?.modelo ?? "",
      categoria: e.categoria,
      comRetirada: ocupados.has(`retirada:${e.id}`),
      comServico: ocupados.has(`servico:${e.id}`),
    }))
    .sort((a, b) => a.placa.localeCompare(b.placa));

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
          <Printer size={16} /> Imprimir programação
        </a>
      </div>

      <Agenda
        key={dia}
        dia={dia}
        hoje={hoje}
        programacoes={paraProgramacoes(doDia.data)}
        pendentes={paraProgramacoes(pendentes.data)}
        veiculos={veiculos}
        quemRetira={sugestoes("retirada")}
        servicos={[...new Set(["LAVAGEM COMPLETA", "POLIMENTO", ...sugestoes("servico")])]}
      />
    </div>
  );
}
