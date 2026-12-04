import { exigirTela } from "@/lib/acesso";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP, formatarDia, formatarHora, inicioDoDiaISO } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { NOME_CATEGORIA, type Categoria } from "@/lib/tipos";
import { CAMPOS, paraProgramacoes } from "../programacoes/dados";
import { Saidas } from "./saidas";

type Estadia = {
  id: string;
  categoria: Categoria;
  saida_em: string | null;
  saida_como: string | null;
  saida_condutor: string | null;
  veiculos: { placa: string; modelo: string | null } | null;
};

// Saídas: o responsável libera os carros que a Programação marcou (ou um carro avulso do pátio).
export default async function PaginaSaidas() {
  await exigirTela("saidas");
  const hoje = dataSP();
  const supabase = await criarClienteServidor();

  const [abertas, naOficina, patio, sairam] = await Promise.all([
    supabase
      .from("agendamentos")
      .select(CAMPOS)
      .in("situacao", ["agendado", "nao_retirado"])
      .lte("data", hoje)
      .order("data")
      .order("hora", { nullsFirst: false })
      .order("criado_em"),
    supabase.from("orcamentos").select("estadia_id").in("situacao", ["aprovado", "em_servico"]).not("estadia_id", "is", null),
    supabase.from("estadias").select("id, categoria, veiculos(placa, modelo)").eq("situacao", "no_patio"),
    supabase
      .from("estadias")
      .select("id, categoria, saida_em, saida_como, saida_condutor, veiculos(placa, modelo)")
      .eq("situacao", "saiu")
      .gte("saida_em", inicioDoDiaISO())
      .order("saida_em", { ascending: false }),
  ]);
  if (abertas.error || naOficina.error || patio.error || sairam.error) {
    throw new Error("Não foi possível carregar as saídas.");
  }

  const programacoes = paraProgramacoes(abertas.data);

  // O que ainda falta fazer em cada carro: avisa antes de liberar.
  const avisos: Record<string, string> = {};
  for (const o of naOficina.data) avisos[o.estadia_id as string] = "Carro ainda na oficina";
  for (const p of programacoes) {
    if (p.tipo === "servico") avisos[p.estadiaId] = [avisos[p.estadiaId], `Falta: ${p.retira ?? "serviço"}`].filter(Boolean).join(" · ");
  }

  const veiculos = (patio.data as unknown as Estadia[])
    .map((e) => ({ estadiaId: e.id, placa: e.veiculos?.placa ?? "" }))
    .sort((a, b) => a.placa.localeCompare(b.placa));
  const lista = sairam.data as unknown as Estadia[];

  return (
    <div className="space-y-5">
      <p className="text-sm text-suave">Carros programados para sair até hoje, {formatarDia(hoje)}.</p>

      <Saidas hoje={hoje} retiradas={programacoes.filter((p) => p.tipo === "retirada")} avisos={avisos} veiculos={veiculos} />

      <section className="rounded-2xl border border-borda bg-painel">
        <h2 className="border-b border-borda px-4 py-2.5 font-semibold">
          Saíram hoje <span className="text-suave">({lista.length})</span>
        </h2>
        {lista.length === 0 ? (
          <p className="px-4 py-3 text-sm text-suave">Nenhuma saída registrada hoje.</p>
        ) : (
          <ul className="divide-y divide-borda">
            {lista.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                <span className="w-12 text-suave">{e.saida_em && formatarHora(e.saida_em)}</span>
                <span className="w-24 text-base font-bold tracking-wider">{formatarPlaca(e.veiculos?.placa ?? "")}</span>
                <span className="w-28">{e.veiculos?.modelo ?? "—"}</span>
                <span className="w-20 text-suave">{NOME_CATEGORIA[e.categoria]}</span>
                <span>{[e.saida_condutor, e.saida_como].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
