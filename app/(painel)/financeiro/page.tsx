import { exigirTela } from "@/lib/acesso";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  calcularResumoDoMes,
  lerFechamento,
  mesAnterior,
  mesAtual,
  mesValido,
  nomeDoMes,
  oficinaPagaNoMes,
} from "@/lib/financeiro";
import { formatarDataHora, formatarDia, formatarDinheiro } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { NOME_CATEGORIA } from "@/lib/tipos";
import { AcoesFechamento } from "./acoes-fechamento";

export default async function Financeiro({ searchParams }: PageProps<"/financeiro">) {
  const acesso = await exigirTela("financeiro");
  void acesso;
  const { mes: pedido } = await searchParams;
  const atual = mesAtual();
  const mes = mesValido(pedido) && pedido <= atual ? pedido : atual;

  const [salvo, oficina] = await Promise.all([lerFechamento(mes), oficinaPagaNoMes(mes)]);
  const resumo = salvo?.resumo ?? (await calcularResumoDoMes(mes));
  const fechamento = salvo?.fechamento ?? null;
  const encerrado = mes < atual;

  // Carros ainda aguardando aprovação não entram na conta: avisa.
  const supabase = await criarClienteServidor();
  const { count: pendentes } = await supabase
    .from("estadias")
    .select("id", { count: "exact", head: true })
    .eq("situacao", "aguardando_aprovacao");

  const situacao = resumo.emAndamento
    ? { texto: `Mês em andamento · previsão até ${formatarDia(resumo.ate)}`, cor: "bg-sky-500/15 text-sky-400" }
    : fechamento?.situacao === "enviado"
      ? { texto: "Fechamento enviado", cor: "bg-green-500/15 text-green-400" }
      : fechamento
        ? { texto: "Fechamento gerado · ainda não enviado", cor: "bg-marca/15 text-marca" }
        : { texto: "Mês encerrado · fechamento não gerado", cor: "bg-yellow-500/15 text-yellow-400" };

  const proximo = mesAnterior(mes, -1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-xl border border-borda bg-painel">
          <Link href={`/financeiro?mes=${mesAnterior(mes)}`} aria-label="Mês anterior" className="p-2.5 hover:text-marca">
            <ChevronLeft size={20} />
          </Link>
          <span className="w-40 text-center font-semibold capitalize">{nomeDoMes(mes)}</span>
          {proximo <= atual ? (
            <Link href={`/financeiro?mes=${proximo}`} aria-label="Próximo mês" className="p-2.5 hover:text-marca">
              <ChevronRight size={20} />
            </Link>
          ) : (
            <span className="p-2.5 text-borda">
              <ChevronRight size={20} />
            </span>
          )}
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${situacao.cor}`}>{situacao.texto}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cartao rotulo={resumo.emAndamento ? "Diárias até hoje" : "Total de diárias"} valor={formatarDinheiro(resumo.total)} destaque />
        <Cartao rotulo="Veículos no mês" valor={String(resumo.veiculos)} />
        <Cartao rotulo="Dias cobrados" valor={String(resumo.diasCobrados)} />
        <Cartao
          rotulo="Oficina paga no mês"
          valor={formatarDinheiro(oficina.total)}
          detalhe={`${oficina.quantidade} orçamento(s) · cobrados no dia`}
        />
      </div>

      {(pendentes ?? 0) > 0 && (
        <p className="rounded-xl border border-yellow-500/40 bg-yellow-500/10 p-3 text-sm text-yellow-400">
          {pendentes} entrada(s) aguardando aprovação ainda <b>não entram</b> no cálculo (não têm diária definida).{" "}
          <Link href="/aprovacao" className="underline">
            Ir para Aprovação
          </Link>
        </p>
      )}

      {fechamento && (
        <p className="text-sm text-suave">
          Valores congelados no fechamento gerado em {formatarDataHora(fechamento.geradoEm)} por {fechamento.geradoPor}
          {fechamento.enviadoEm && ` · enviado em ${formatarDataHora(fechamento.enviadoEm)} por ${fechamento.enviadoPor}`}.
        </p>
      )}

      <AcoesFechamento
        mes={mes}
        nomeMes={nomeDoMes(mes)}
        encerrado={encerrado}
        situacao={fechamento?.situacao ?? null}
        temLinhas={resumo.linhas.length > 0}
      />

      {resumo.linhas.length === 0 ? (
        <p className="rounded-2xl border border-borda bg-painel p-6 text-sm text-suave">
          Nenhum veículo aprovado no pátio em {nomeDoMes(mes)}.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-borda bg-painel">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-painel-2 text-left text-xs text-suave">
              <tr>
                <th className="px-3 py-2 font-medium">Placa</th>
                <th className="px-3 py-2 font-medium">Categoria</th>
                <th className="px-3 py-2 font-medium">Entrada</th>
                <th className="px-3 py-2 font-medium">Saída</th>
                <th className="px-3 py-2 text-right font-medium">Dias no mês</th>
                <th className="px-3 py-2 text-right font-medium">Carência</th>
                <th className="px-3 py-2 text-right font-medium">Cobrados</th>
                <th className="px-3 py-2 text-right font-medium">Diária</th>
                <th className="px-3 py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borda">
              {resumo.linhas.map((l) => {
                const valores = [...new Set(l.trechos.map((t) => t.valor))];
                return (
                  <tr key={l.estadiaId} className="hover:bg-painel-2">
                    <td className="px-3 py-2">
                      <Link href={`/veiculos/${l.placa}`} className="font-bold tracking-wider hover:text-marca">
                        {formatarPlaca(l.placa)}
                      </Link>
                    </td>
                    <td className="px-3 py-2">{NOME_CATEGORIA[l.categoria]}</td>
                    <td className="px-3 py-2">{formatarDia(l.entrada)}</td>
                    <td className="px-3 py-2">{l.saida ? formatarDia(l.saida) : <span className="text-suave">no pátio</span>}</td>
                    <td className="px-3 py-2 text-right">{l.diasNoMes}</td>
                    <td className="px-3 py-2 text-right text-suave">{l.diasCarencia || "—"}</td>
                    <td className="px-3 py-2 text-right font-semibold">{l.diasCobrados}</td>
                    <td className="px-3 py-2 text-right" title={l.trechos.map((t) => `${formatarDia(t.de)} a ${formatarDia(t.ate)}: ${t.dias} × ${formatarDinheiro(t.valor)}`).join("\n")}>
                      {valores.length ? valores.map((v) => formatarDinheiro(v)).join(" / ") : "—"}
                      {l.semValor > 0 && <span className="block text-xs text-perigo">{l.semValor} dia(s) sem valor</span>}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">{formatarDinheiro(l.total)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-fundo font-semibold">
                <td colSpan={6} className="px-3 py-3">
                  TOTAL · {resumo.veiculos} veículo(s)
                </td>
                <td className="px-3 py-3 text-right">{resumo.diasCobrados}</td>
                <td />
                <td className="px-3 py-3 text-right text-lg text-marca">{formatarDinheiro(resumo.total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="text-xs text-suave">
        Regra: contam o dia da entrada e o da saída; os 3 primeiros dias de cada passagem são carência; mudança de diária
        vale a partir da data definida. Passe o mouse sobre a diária para ver os períodos.
      </p>
    </div>
  );
}

function Cartao({ rotulo, valor, detalhe, destaque }: { rotulo: string; valor: string; detalhe?: string; destaque?: boolean }) {
  return (
    <div className="rounded-2xl border border-borda bg-painel p-4">
      <p className="text-xs text-suave">{rotulo}</p>
      <p className={`mt-1 text-xl font-bold ${destaque ? "text-marca" : ""}`}>{valor}</p>
      {detalhe && <p className="text-xs text-suave">{detalhe}</p>}
    </div>
  );
}
