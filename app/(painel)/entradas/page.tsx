import { exigirTela } from "@/lib/acesso";
import { criarClienteServidor } from "@/lib/supabase/server";
import { formatarHora, inicioDoDiaISO } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { NOME_CATEGORIA, NOME_SITUACAO, type EstadiaComVeiculo } from "@/lib/tipos";
import { FormEntrada } from "./form-entrada";

export default async function Entradas() {
  const acesso = await exigirTela("entradas");
  void acesso;
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("estadias")
    .select("id, categoria, entrada_em, avaria, avaria_descricao, observacoes, situacao, veiculos(placa), estadia_fotos(caminho)")
    .gte("entrada_em", inicioDoDiaISO())
    .order("entrada_em", { ascending: false })
    .limit(50);
  const hoje = (data ?? []) as unknown as EstadiaComVeiculo[];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,28rem)_1fr]">
      <section>
        <h2 className="mb-3 text-lg font-semibold">Nova entrada</h2>
        <FormEntrada />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">
          Entradas de hoje <span className="text-suave">({hoje.length})</span>
        </h2>
        {hoje.length === 0 ? (
          <p className="rounded-2xl border border-borda bg-painel p-6 text-sm text-suave">
            Nenhuma entrada registrada hoje.
          </p>
        ) : (
          <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-painel">
            {hoje.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <span className="w-12 text-sm text-suave">{formatarHora(e.entrada_em)}</span>
                <span className="font-bold tracking-wider">
                  {e.veiculos ? formatarPlaca(e.veiculos.placa) : "—"}
                </span>
                <span className="rounded bg-painel-2 px-2 py-0.5 text-xs">{NOME_CATEGORIA[e.categoria]}</span>
                {e.avaria && (
                  <span className="rounded bg-marca/15 px-2 py-0.5 text-xs text-marca">Avaria</span>
                )}
                <span className="ml-auto text-xs text-suave">{NOME_SITUACAO[e.situacao]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
