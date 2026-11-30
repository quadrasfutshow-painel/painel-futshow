import { exigirTela } from "@/lib/acesso";
import { FiltroPlaca } from "../filtro-placa";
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
  type LinhaFechamento,
} from "@/lib/financeiro";
import { somaServicos } from "@/lib/diarias";
import { formatarDataHora, formatarDia, formatarDinheiro } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { NOME_CATEGORIA, type Categoria } from "@/lib/tipos";
import { AcoesFechamento } from "./acoes-fechamento";

const PARAM: Record<Categoria, string> = { "0KM": "0km", SEMINOVO: "seminovo" };

export default async function Financeiro({ searchParams }: PageProps<"/financeiro">) {
  await exigirTela("financeiro");
  const { mes: pedido, cat } = await searchParams;
  const atual = mesAtual();
  const mes = mesValido(pedido) && pedido <= atual ? pedido : atual;
  const categoria: Categoria = cat === "seminovo" ? "SEMINOVO" : "0KM";
  const link = (m: string, c: Categoria = categoria) => `/financeiro?mes=${m}&cat=${PARAM[c]}`;

  const [salvo, oficina] = await Promise.all([lerFechamento(mes, categoria), oficinaPagaNoMes(mes)]);
  const resumo = salvo?.resumo ?? (await calcularResumoDoMes(mes, categoria));
  const fechamento = salvo?.fechamento ?? null;
  const encerrado = mes < atual;

  // Carros ainda aguardando aprovação não entram na conta: avisa.
  const supabase = await criarClienteServidor();
  const { count: pendentes } = await supabase
    .from("estadias")
    .select("id", { count: "exact", head: true })
    .eq("situacao", "aguardando_aprovacao")
    .eq("categoria", categoria);

  const situacao = resumo.emAndamento
    ? { texto: `Mês em andamento · previsão até ${formatarDia(resumo.ate)}`, cor: "bg-sky-500/15 text-sky-400" }
    : fechamento?.situacao === "enviado"
      ? { texto: "Fechamento enviado", cor: "bg-green-500/15 text-green-400" }
      : fechamento
        ? { texto: "Fechamento gerado · ainda não enviado", cor: "bg-marca/15 text-marca" }
        : { texto: "Mês encerrado · fechamento não gerado", cor: "bg-yellow-500/15 text-yellow-400" };

  const proximo = mesAnterior(mes, -1);
  const zero = categoria === "0KM";
  const noPatio = resumo.linhas.filter((l) => !saiu(l)).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-xl border border-borda bg-painel">
          <Link href={link(mesAnterior(mes))} aria-label="Mês anterior" className="p-2.5 hover:text-marca">
            <ChevronLeft size={20} />
          </Link>
          <span className="w-40 text-center font-semibold capitalize">{nomeDoMes(mes)}</span>
          {proximo <= atual ? (
            <Link href={link(proximo)} aria-label="Próximo mês" className="p-2.5 hover:text-marca">
              <ChevronRight size={20} />
            </Link>
          ) : (
            <span className="p-2.5 text-borda">
              <ChevronRight size={20} />
            </span>
          )}
        </div>
        <nav className="flex rounded-xl border border-borda bg-painel p-1 text-sm font-semibold">
          {(["0KM", "SEMINOVO"] as Categoria[]).map((c) => (
            <Link
              key={c}
              href={link(mes, c)}
              aria-current={c === categoria ? "page" : undefined}
              className={`rounded-lg px-4 py-1.5 ${c === categoria ? "bg-marca text-black" : "text-suave hover:text-texto"}`}
            >
              {c === "0KM" ? "0 KM" : "Seminovos"}
            </Link>
          ))}
        </nav>
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${situacao.cor}`}>{situacao.texto}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cartao
          rotulo={`Total ${zero ? "0 KM" : "Seminovos"}${resumo.emAndamento ? " até hoje" : ""}`}
          valor={formatarDinheiro(resumo.total)}
          destaque
        />
        <Cartao rotulo="Diárias" valor={formatarDinheiro(resumo.totalDiarias)} detalhe={`${resumo.diasCobrados} diária(s) cobrada(s)`} />
        <Cartao
          rotulo={zero ? "Serviços de saída" : "Serviços de entrada e saída"}
          valor={formatarDinheiro(resumo.totalServicos)}
          detalhe={zero ? `${resumo.saidas} carro(s) saíram` : `${resumo.entradas} entrada(s) · ${resumo.saidas} saída(s)`}
        />
        <Cartao rotulo="Veículos no mês" valor={String(resumo.veiculos)} detalhe={`${noPatio} no pátio no fim do período`} />
      </div>

      <p className="text-sm text-suave">
        Oficina paga em <span className="capitalize">{nomeDoMes(mes)}</span>: <b className="text-texto">{formatarDinheiro(oficina.total)}</b>{" "}
        ({oficina.quantidade} orçamento(s), cobrados no dia, fora deste fechamento).
      </p>

      {(pendentes ?? 0) > 0 && (
        <p className="rounded-xl border border-yellow-500/40 bg-yellow-500/10 p-3 text-sm text-yellow-400">
          {pendentes} entrada(s) {NOME_CATEGORIA[categoria]} aguardando aprovação ainda <b>não entram</b> no cálculo (não têm
          diária definida).{" "}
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
        categoria={categoria}
        encerrado={encerrado}
        situacao={fechamento?.situacao ?? null}
        temLinhas={resumo.linhas.length > 0}
      />

      {resumo.linhas.length === 0 ? (
        <p className="rounded-2xl border border-borda bg-painel p-6 text-sm text-suave">
          Nenhum veículo {NOME_CATEGORIA[categoria]} aprovado no pátio em {nomeDoMes(mes)}.
        </p>
      ) : (
        <TabelaMedicao linhas={resumo.linhas} total={resumo.total} veiculos={resumo.veiculos} />
      )}

      <p className="text-xs text-suave">
        Regra: cobra cada noite no pátio (conta o dia da entrada, não o da saída); carro no pátio paga o mês inteiro; as primeiras
        diárias de cada passagem são carência, mesmo atravessando a virada do mês;{" "}
        {zero
          ? "todo carro que sai paga os serviços de saída."
          : "checklist de entrada e recebimento no mês em que o carro chega; checklist de saída e manobra no mês em que sai."}{" "}
        Valores em Configurações. Passe o mouse sobre os serviços para ver o detalhe.
      </p>
    </div>
  );
}

const th = "px-3 py-2 font-medium";
const thR = `${th} text-right`;
const td = "px-3 py-2";
const tdR = `${td} text-right`;

function PlacaLink({ placa }: { placa: string }) {
  return (
    <Link href={`/veiculos/${placa}`} className="font-bold tracking-wider hover:text-marca">
      {formatarPlaca(placa)}
    </Link>
  );
}

const NOME_SERVICO: Record<string, string> = {
  checklist: "Checklist",
  lavagem: "Lavagem",
  combustivel: "Combustível",
  abastecimento: "Abastecimento",
  movimentacao: "Movimentação",
  checklistEntrada: "Checklist de entrada",
  recebimento: "Recebimento devolução",
  checklistSaida: "Checklist de saída",
};

const saiu = (l: LinhaFechamento) => l.saida !== null && l.saida <= l.fim;

function detalheServicos(l: LinhaFechamento): string | undefined {
  const itens = [...Object.entries(l.servicosEntrada ?? {}), ...Object.entries(l.servicosSaida ?? {})];
  return itens.length ? itens.map(([k, v]) => `${NOME_SERVICO[k] ?? k}: ${formatarDinheiro(v)}`).join("\n") : undefined;
}

function TabelaMedicao({ linhas, total, veiculos }: { linhas: LinhaFechamento[]; total: number; veiculos: number }) {
  return (
    <>
    <FiltroPlaca alvo="tabela-medicao" total={linhas.length} />
    <div className="overflow-x-auto rounded-2xl border border-borda bg-painel">
      <table id="tabela-medicao" className="w-full min-w-[1080px] text-sm">
        <thead className="bg-painel-2 text-left text-xs text-suave">
          <tr>
            <th className={th}>Placa</th>
            <th className={th}>Status</th>
            <th className={th}>Entrada</th>
            <th className={th}>Início</th>
            <th className={th}>Final</th>
            <th className={thR}>Diária</th>
            <th className={thR}>Qtd</th>
            <th className={thR}>Carência</th>
            <th className={thR}>Desconto</th>
            <th className={thR}>Diárias</th>
            <th className={thR}>Serviços</th>
            <th className={thR}>Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-borda">
          {linhas.map((l) => {
            const servicos = somaServicos(l.servicosEntrada, l.servicosSaida);
            return (
              <tr key={l.estadiaId} className="hover:bg-painel-2" data-placa={l.placa}>
                <td className={td}>
                  <PlacaLink placa={l.placa} />
                </td>
                <td className={td}>{saiu(l) ? "Saiu" : <span className="text-sky-400">No pátio</span>}</td>
                <td className={td}>{formatarDia(l.entrada)}</td>
                <td className={td}>{formatarDia(l.inicio)}</td>
                <td className={td}>{formatarDia(l.fim)}</td>
                <td
                  className={tdR}
                  title={l.trechos.map((t) => `${formatarDia(t.de)} a ${formatarDia(t.ate)}: ${t.dias} × ${formatarDinheiro(t.valor)}`).join("\n")}
                >
                  {l.diaria !== null ? formatarDinheiro(l.diaria) : "—"}
                  {l.semValor > 0 && <span className="block text-xs text-perigo">{l.semValor} dia(s) sem valor</span>}
                </td>
                <td className={tdR}>{l.diasNoMes}</td>
                <td className={`${tdR} text-suave`}>{l.diasCarencia || "—"}</td>
                <td className={`${tdR} text-suave`}>{l.descontoCarencia ? formatarDinheiro(l.descontoCarencia) : "—"}</td>
                <td className={tdR}>{formatarDinheiro(l.valorDiarias)}</td>
                <td className={tdR} title={detalheServicos(l)}>
                  {servicos ? formatarDinheiro(servicos) : "—"}
                </td>
                <td className={`${tdR} font-semibold`}>{formatarDinheiro(l.total)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="bg-fundo font-semibold">
            <td colSpan={11} className="px-3 py-3">
              TOTAL · {veiculos} veículo(s)
            </td>
            <td className="px-3 py-3 text-right text-lg text-marca">{formatarDinheiro(total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
    </>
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
