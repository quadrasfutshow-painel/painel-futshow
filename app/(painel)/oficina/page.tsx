import { exigirTela } from "@/lib/acesso";
import Link from "next/link";
import { criarClienteServidor } from "@/lib/supabase/server";
import { diasNoPatio, formatarDataHora, formatarDinheiro } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { NOME_CLIENTE, type ClienteOrcamento } from "@/lib/tipos";
import { BotaoEtapa } from "./botao-etapa";

type Linha = {
  id: string;
  numero: number;
  cliente: ClienteOrcamento;
  placa: string;
  modelo: string | null;
  situacao: "aprovado" | "em_servico" | "concluido" | "pago";
  aprovado_em: string;
  em_servico_em: string | null;
  concluido_em: string | null;
  pago_em: string | null;
  orcamento_itens: { quantidade: number; descricao: string; valor_unitario: number }[];
};

// Oficina: orçamentos aprovados, de "pendente" (aguardando começar) até o pagamento.
export default async function Oficina() {
  const acesso = await exigirTela("oficina");
  void acesso;
  const supabase = await criarClienteServidor();
  const campos =
    "id, numero, cliente, placa, modelo, situacao, aprovado_em, em_servico_em, concluido_em, pago_em, orcamento_itens(quantidade, descricao, valor_unitario)";

  const [{ data: ativos }, { data: pagos }] = await Promise.all([
    supabase.from("orcamentos").select(campos).in("situacao", ["aprovado", "em_servico", "concluido"]).order("aprovado_em"),
    supabase.from("orcamentos").select(campos).eq("situacao", "pago").order("pago_em", { ascending: false }).limit(10),
  ]);
  const lista = (ativos ?? []) as unknown as Linha[];
  const pendentes = lista.filter((o) => o.situacao === "aprovado");
  const emServico = lista.filter((o) => o.situacao === "em_servico");
  const concluidos = lista.filter((o) => o.situacao === "concluido");
  const pagosRecentes = (pagos ?? []) as unknown as Linha[];

  return (
    <div className="space-y-8">
      <Secao titulo="Pendentes · aprovados, aguardando começar" quantidade={pendentes.length} vazio="Nenhum orçamento pendente.">
        {pendentes.map((o) => (
          <Cartao key={o.id} o={o} detalhe={`Aprovado em ${formatarDataHora(o.aprovado_em)}`} dias={diasNoPatio(o.aprovado_em)}>
            <BotaoEtapa id={o.id} para="em_servico" texto="Começar serviço" />
          </Cartao>
        ))}
      </Secao>

      <Secao titulo="Em serviço" quantidade={emServico.length} vazio="Nenhum carro em serviço.">
        {emServico.map((o) => (
          <Cartao
            key={o.id}
            o={o}
            detalhe={`Em serviço desde ${formatarDataHora(o.em_servico_em ?? o.aprovado_em)}`}
            dias={diasNoPatio(o.em_servico_em ?? o.aprovado_em)}
          >
            <BotaoEtapa id={o.id} para="concluido" texto="Serviço finalizado" />
          </Cartao>
        ))}
      </Secao>

      <Secao titulo="Finalizados · aguardando pagamento" quantidade={concluidos.length} vazio="Nenhum serviço aguardando pagamento.">
        {concluidos.map((o) => (
          <Cartao key={o.id} o={o} detalhe={`Finalizado em ${formatarDataHora(o.concluido_em as string)}`}>
            <BotaoEtapa id={o.id} para="pago" texto="Marcar como pago" />
          </Cartao>
        ))}
      </Secao>

      <Secao titulo="Pagos recentemente" quantidade={pagosRecentes.length} vazio="Nenhum pagamento registrado ainda.">
        {pagosRecentes.map((o) => (
          <Cartao key={o.id} o={o} detalhe={`Pago em ${formatarDataHora(o.pago_em as string)}`} />
        ))}
      </Secao>
    </div>
  );
}

function Secao({
  titulo,
  quantidade,
  vazio,
  children,
}: {
  titulo: string;
  quantidade: number;
  vazio: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">
        {titulo} <span className="text-suave">({quantidade})</span>
      </h2>
      {quantidade === 0 ? (
        <p className="rounded-2xl border border-borda bg-painel p-6 text-sm text-suave">{vazio}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{children}</ul>
      )}
    </section>
  );
}

function Cartao({
  o,
  detalhe,
  dias,
  children,
}: {
  o: Linha;
  detalhe: string;
  dias?: number;
  children?: React.ReactNode;
}) {
  const total = o.orcamento_itens.reduce((s, i) => s + Number(i.quantidade) * Number(i.valor_unitario), 0);
  return (
    <li className="flex flex-col rounded-2xl border border-borda bg-painel p-4">
      <div className="flex items-start justify-between gap-2">
        <Link href={`/orcamentos/${o.id}`} className="hover:text-marca">
          <span className="block text-xl font-bold tracking-wider">{formatarPlaca(o.placa)}</span>
          <span className="text-sm text-suave">
            Nº {o.numero} · {NOME_CLIENTE[o.cliente]}
            {o.modelo ? ` · ${o.modelo}` : ""}
          </span>
        </Link>
        <span className="text-right">
          <span className="block font-semibold">{formatarDinheiro(total)}</span>
          {dias !== undefined && (
            <span className="text-xs text-marca">
              {dias} {dias === 1 ? "dia" : "dias"}
            </span>
          )}
        </span>
      </div>
      <p className="mt-1 text-xs text-suave">{detalhe}</p>
      <ul className="mt-3 flex-1 space-y-0.5 text-sm">
        {o.orcamento_itens.map((i, n) => (
          <li key={n} className="truncate">
            • {i.descricao}
          </li>
        ))}
      </ul>
      {children && <div className="mt-3">{children}</div>}
    </li>
  );
}
