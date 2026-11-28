import { exigirTela } from "@/lib/acesso";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Search } from "lucide-react";
import { criarClienteServidor } from "@/lib/supabase/server";
import { diasNoPatio, formatarDataHora, formatarDinheiro } from "@/lib/datas";
import { formatarPlaca, normalizarPlaca } from "@/lib/placa";
import { NOME_CATEGORIA, type Categoria } from "@/lib/tipos";

type NoPatio = {
  id: string;
  categoria: Categoria;
  entrada_em: string;
  veiculos: { placa: string } | null;
  estadia_diarias: { valor: number; vigente_desde: string }[];
};

export default async function Veiculos({ searchParams }: PageProps<"/veiculos">) {
  const acesso = await exigirTela("veiculos");
  void acesso;
  const { placa: busca } = await searchParams;
  const termo = normalizarPlaca(typeof busca === "string" ? busca : "");
  const supabase = await criarClienteServidor();

  // Busca por placa: placa exata abre a ficha direto; parte da placa lista as parecidas.
  let encontrados: { placa: string }[] | null = null;
  if (termo) {
    const { data } = await supabase
      .from("veiculos")
      .select("placa")
      .ilike("placa", `%${termo}%`)
      .order("placa")
      .limit(30);
    encontrados = data ?? [];
    if (encontrados.some((v) => v.placa === termo)) redirect(`/veiculos/${termo}`);
  }

  const { data } = await supabase
    .from("estadias")
    .select("id, categoria, entrada_em, veiculos(placa), estadia_diarias(valor, vigente_desde)")
    .eq("situacao", "no_patio")
    .order("entrada_em", { ascending: true });
  const patio = (data ?? []) as unknown as NoPatio[];

  const diariaAtual = (e: NoPatio) =>
    [...e.estadia_diarias].sort((a, b) => b.vigente_desde.localeCompare(a.vigente_desde))[0]?.valor;

  return (
    <div className="space-y-6">
      <form className="flex gap-2" action="/veiculos">
        <div className="flex flex-1 items-center rounded-lg border border-borda bg-painel focus-within:border-marca">
          <Search size={18} className="ml-3 shrink-0 text-suave" />
          <input
            name="placa"
            defaultValue={typeof busca === "string" ? busca : ""}
            placeholder="Buscar placa (ex.: ABC1D23)"
            autoCapitalize="characters"
            autoComplete="off"
            className="w-full bg-transparent px-3 py-3 uppercase outline-none placeholder:normal-case"
          />
        </div>
        <button className="rounded-lg bg-marca px-4 font-semibold text-black hover:bg-marca-forte">Buscar</button>
      </form>

      {encontrados && (
        <section className="rounded-2xl border border-borda bg-painel p-4">
          {encontrados.length === 0 ? (
            <p className="text-sm text-suave">Nenhum veículo encontrado com &quot;{formatarPlaca(termo)}&quot;.</p>
          ) : (
            <>
              <p className="mb-2 text-sm text-suave">Placas encontradas:</p>
              <div className="flex flex-wrap gap-2">
                {encontrados.map((v) => (
                  <Link
                    key={v.placa}
                    href={`/veiculos/${v.placa}`}
                    className="rounded-lg border border-borda bg-fundo px-3 py-2 font-bold tracking-wider hover:border-marca"
                  >
                    {formatarPlaca(v.placa)}
                  </Link>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">
          No pátio agora <span className="text-suave">({patio.length})</span>
        </h2>
        {patio.length === 0 ? (
          <p className="rounded-2xl border border-borda bg-painel p-6 text-sm text-suave">
            Nenhum veículo aprovado no pátio.
          </p>
        ) : (
          <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-painel">
            {patio.map((e) => {
              const placa = e.veiculos?.placa ?? "";
              const valor = diariaAtual(e);
              const dias = diasNoPatio(e.entrada_em);
              return (
                <li key={e.id}>
                  <Link
                    href={`/veiculos/${placa}`}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-painel-2"
                  >
                    <span className="font-bold tracking-wider">{formatarPlaca(placa)}</span>
                    <span className="rounded bg-painel-2 px-2 py-0.5 text-xs">{NOME_CATEGORIA[e.categoria]}</span>
                    <span className="text-xs text-suave">desde {formatarDataHora(e.entrada_em)}</span>
                    <span className="ml-auto flex items-center gap-3 text-sm">
                      <span className={dias > 3 ? "text-marca" : "text-suave"}>
                        {dias} {dias === 1 ? "dia" : "dias"}
                      </span>
                      {acesso.verValores && valor !== undefined && <span>{formatarDinheiro(Number(valor))}/dia</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-xs text-suave">Em laranja: já passou da carência de 3 dias.</p>
      </section>
    </div>
  );
}
