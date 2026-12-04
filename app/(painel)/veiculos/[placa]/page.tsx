import { exigirTela } from "@/lib/acesso";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP, diasNoPatio, formatarDataHora, formatarDia, formatarDinheiro } from "@/lib/datas";
import { formatarPlaca, normalizarPlaca } from "@/lib/placa";
import {
  COR_SITUACAO_ORCAMENTO,
  NOME_CATEGORIA,
  NOME_SITUACAO,
  NOME_SITUACAO_ORCAMENTO,
  type Categoria,
  type Situacao,
  type SituacaoOrcamento,
} from "@/lib/tipos";
import { AcoesEstadia } from "./acoes-estadia";
import { Fotos } from "./fotos";

type Estadia = {
  id: string;
  categoria: Categoria;
  entrada_em: string;
  avaria: boolean;
  avaria_descricao: string | null;
  observacoes: string | null;
  situacao: Situacao;
  criado_por: string | null;
  aprovado_por: string | null;
  aprovado_em: string | null;
  saida_em: string | null;
  saida_como: string | null;
  saida_condutor: string | null;
  saida_por: string | null;
  estadia_fotos: { caminho: string }[];
  estadia_diarias: { valor: number; vigente_desde: string; definido_por: string | null; definido_em: string }[];
  orcamentos: {
    id: string;
    data: string;
    situacao: SituacaoOrcamento;
    modelo: string | null;
    orcamento_itens: { quantidade: number; valor_unitario: number }[];
  }[];
};

const COR_SITUACAO: Record<Situacao, string> = {
  aguardando_aprovacao: "bg-yellow-500/15 text-yellow-400",
  no_patio: "bg-green-500/15 text-green-400",
  saiu: "bg-painel-2 text-suave",
  cancelada: "bg-perigo/15 text-perigo",
};

export default async function FichaVeiculo({ params }: PageProps<"/veiculos/[placa]">) {
  const acesso = await exigirTela("veiculos");
  void acesso;
  const { placa: bruta } = await params;
  const placa = normalizarPlaca(decodeURIComponent(bruta));
  const supabase = await criarClienteServidor();

  const { data: veiculo } = await supabase
    .from("veiculos")
    .select("id, placa, empresa, criado_em")
    .eq("placa", placa)
    .maybeSingle();
  if (!veiculo) notFound();

  const [{ data: dadosEstadias }, { data: perfis }, { data: dadosForaDoPatio }] = await Promise.all([
    supabase
      .from("estadias")
      .select(
        "id, categoria, entrada_em, avaria, avaria_descricao, observacoes, situacao, criado_por, aprovado_por, aprovado_em, saida_em, saida_como, saida_condutor, saida_por, estadia_fotos(caminho), estadia_diarias(valor, vigente_desde, definido_por, definido_em), orcamentos(id, data, situacao, modelo, orcamento_itens(quantidade, valor_unitario))",
      )
      .eq("veiculo_id", veiculo.id)
      .order("entrada_em", { ascending: false }),
    supabase.from("perfis").select("id, nome"),
    // Orçamentos feitos com o carro fora do pátio (ex.: Usecar, particular).
    supabase
      .from("orcamentos")
      .select("id, data, situacao, modelo, orcamento_itens(quantidade, valor_unitario)")
      .eq("placa", veiculo.placa)
      .is("estadia_id", null)
      .order("data", { ascending: false }),
  ]);
  const foraDoPatio = (dadosForaDoPatio ?? []) as unknown as Estadia["orcamentos"];
  const estadias = (dadosEstadias ?? []) as unknown as Estadia[];
  const nomes = new Map((perfis ?? []).map((p) => [p.id as string, (p.nome as string) ?? "usuário"]));
  const quem = (id: string | null) => (id ? (nomes.get(id) ?? "usuário") : "—");

  // Links temporários (1 hora) para as fotos privadas.
  const caminhos = estadias.flatMap((e) => e.estadia_fotos.map((f) => f.caminho));
  const urls = new Map<string, string>();
  if (caminhos.length > 0) {
    const { data } = await supabase.storage.from("avarias").createSignedUrls(caminhos, 3600);
    data?.forEach((d) => d.path && d.signedUrl && urls.set(d.path, d.signedUrl));
  }

  const aberta = estadias.find((e) => e.situacao === "no_patio" || e.situacao === "aguardando_aprovacao");
  const passagens = estadias.filter((e) => e.situacao !== "cancelada").length;

  // Retirada agendada (Programações) para o carro que está no pátio.
  const { data: agendamento } = aberta
    ? await supabase
        .from("agendamentos")
        .select("data, hora, hora_texto, retira, situacao")
        .eq("estadia_id", aberta.id)
        .eq("tipo", "retirada")
        .in("situacao", ["agendado", "nao_retirado"])
        .maybeSingle()
    : { data: null };

  return (
    <div className="space-y-5">
      <Link href="/veiculos" className="inline-flex items-center gap-1 text-sm text-suave hover:text-texto">
        <ArrowLeft size={16} /> Veículos
      </Link>

      <header className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-borda bg-painel p-5">
        <div>
          <p className="text-3xl font-bold tracking-widest">{formatarPlaca(veiculo.placa)}</p>
          <p className="text-sm text-suave">
            {veiculo.empresa} · {passagens} {passagens === 1 ? "passagem" : "passagens"} pelo pátio
          </p>
        </div>
        {aberta ? (
          <span className={`rounded-full px-3 py-1 text-sm font-medium ${COR_SITUACAO[aberta.situacao]}`}>
            {NOME_SITUACAO[aberta.situacao]}
            {aberta.situacao === "no_patio" && ` · ${diasNoPatio(aberta.entrada_em)} dia(s)`}
          </span>
        ) : (
          <span className="rounded-full bg-painel-2 px-3 py-1 text-sm text-suave">Fora do pátio</span>
        )}
        {agendamento && (
          <Link
            href={`/programacoes?data=${agendamento.data}`}
            className="w-full rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-sm text-sky-300 hover:underline"
          >
            {agendamento.situacao === "nao_retirado" ? "Não retirou na data agendada" : "Retirada agendada"} para{" "}
            {formatarDia(agendamento.data as string)}
            {agendamento.hora ? ` às ${String(agendamento.hora).slice(0, 5)}` : agendamento.hora_texto ? ` · ${agendamento.hora_texto}` : ""}
            {agendamento.retira ? ` · ${agendamento.retira}` : ""}
          </Link>
        )}
      </header>

      <h2 className="text-lg font-semibold">Histórico</h2>
      {estadias.length === 0 && <p className="text-sm text-suave">Nenhuma passagem registrada.</p>}

      <ol className="space-y-4">
        {estadias.map((e) => {
          const diarias = [...e.estadia_diarias].sort((a, b) => a.vigente_desde.localeCompare(b.vigente_desde));
          const fotos = e.estadia_fotos.map((f) => urls.get(f.caminho)).filter((u): u is string => Boolean(u));
          return (
            <li key={e.id} className="rounded-2xl border border-borda bg-painel p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${COR_SITUACAO[e.situacao]}`}>
                  {NOME_SITUACAO[e.situacao]}
                </span>
                <span className="rounded bg-painel-2 px-2 py-0.5 text-xs">{NOME_CATEGORIA[e.categoria]}</span>
                {e.situacao !== "cancelada" && (
                  <span className="ml-auto text-xs text-suave">
                    {diasNoPatio(e.entrada_em, e.saida_em)} dia(s) no pátio
                  </span>
                )}
              </div>

              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <Linha rotulo="Entrada" valor={`${formatarDataHora(e.entrada_em)} · por ${quem(e.criado_por)}`} />
                {e.aprovado_em && (
                  <Linha rotulo="Aprovação" valor={`${formatarDataHora(e.aprovado_em)} · por ${quem(e.aprovado_por)}`} />
                )}
                {e.saida_em && (
                  <Linha rotulo="Saída" valor={`${formatarDataHora(e.saida_em)} · por ${quem(e.saida_por)}`} />
                )}
                {e.saida_como && <Linha rotulo="Como saiu" valor={e.saida_como} />}
                {e.saida_condutor && <Linha rotulo="Condutor" valor={e.saida_condutor} />}
              </dl>

              {e.avaria && (
                <div className="mt-3 rounded-xl border border-marca/30 bg-marca/5 p-3 text-sm">
                  <p className="flex items-start gap-2 text-marca">
                    <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {e.avaria_descricao}
                  </p>
                  {fotos.length > 0 && <Fotos urls={fotos} />}
                </div>
              )}

              {e.observacoes && (
                <p className="mt-3 whitespace-pre-line rounded-xl border border-borda bg-fundo p-3 text-sm">
                  {e.observacoes}
                </p>
              )}

              {acesso.verValores && diarias.length > 0 && (
                <div className="mt-3">
                  <p className="mb-1 text-xs text-suave">Valor da diária</p>
                  <ul className="space-y-1 text-sm">
                    {diarias.map((d) => (
                      <li key={d.vigente_desde} className="flex flex-wrap gap-x-2">
                        <span className="font-semibold">{formatarDinheiro(Number(d.valor))}</span>
                        <span className="text-suave">
                          a partir de {formatarDia(d.vigente_desde)} · definido por {quem(d.definido_por)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(e.orcamentos.length > 0 || e.situacao === "no_patio") && (
                <div className="mt-3">
                  <p className="mb-1 text-xs text-suave">Orçamentos</p>
                  {e.orcamentos.length === 0 && <p className="text-sm text-suave">Nenhum orçamento.</p>}
                  <ul className="space-y-1 text-sm">
                    {[...e.orcamentos]
                      .sort((a, b) => b.data.localeCompare(a.data))
                      .map((o) => (
                        <li key={o.id}>
                          <Link href={`/orcamentos/${o.id}`} className="flex flex-wrap items-center gap-2 hover:text-marca">
                            <span className="text-suave">{formatarDia(o.data)}</span>
                            <span className={`font-semibold ${acesso.verValores ? "" : "hidden"}`}>
                              {formatarDinheiro(
                                o.orcamento_itens.reduce((s, i) => s + Number(i.quantidade) * Number(i.valor_unitario), 0),
                              )}
                            </span>
                            <span className={`rounded-full px-2 py-0.5 text-xs ${COR_SITUACAO_ORCAMENTO[o.situacao]}`}>
                              {NOME_SITUACAO_ORCAMENTO[o.situacao]}
                            </span>
                          </Link>
                        </li>
                      ))}
                  </ul>
                  {e.situacao === "no_patio" && (
                    <Link
                      href={`/orcamentos/novo?placa=${veiculo.placa}`}
                      className="mt-2 inline-block text-sm text-marca hover:underline"
                    >
                      + Novo orçamento
                    </Link>
                  )}
                </div>
              )}

              {e.situacao === "no_patio" && (
                <AcoesEstadia
                  estadiaId={e.id}
                  placa={veiculo.placa}
                  entradaDia={dataSP(new Date(e.entrada_em))}
                  diariaAtual={diarias.length ? Number(diarias[diarias.length - 1].valor) : null}
                  podeAlterarDiaria={acesso.verValores}
                  servicoPendente={e.orcamentos.some((o) => o.situacao === "aprovado" || o.situacao === "em_servico")}
                />
              )}
            </li>
          );
        })}
      </ol>

      {foraDoPatio.length > 0 && (
        <section className="rounded-2xl border border-borda bg-painel p-4">
          <p className="mb-1 text-xs text-suave">Orçamentos com o carro fora do pátio</p>
          <ul className="space-y-1 text-sm">
            {foraDoPatio.map((o) => (
              <li key={o.id}>
                <Link href={`/orcamentos/${o.id}`} className="flex flex-wrap items-center gap-2 hover:text-marca">
                  <span className="text-suave">{formatarDia(o.data)}</span>
                  <span className={`font-semibold ${acesso.verValores ? "" : "hidden"}`}>
                    {formatarDinheiro(o.orcamento_itens.reduce((s, i) => s + Number(i.quantidade) * Number(i.valor_unitario), 0))}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${COR_SITUACAO_ORCAMENTO[o.situacao]}`}>
                    {NOME_SITUACAO_ORCAMENTO[o.situacao]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs text-suave">{rotulo}</dt>
      <dd>{valor}</dd>
    </div>
  );
}
