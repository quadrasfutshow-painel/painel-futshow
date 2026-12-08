import { exigirTela } from "@/lib/acesso";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2 } from "lucide-react";
import { carregarOrcamento } from "@/lib/orcamento";
import { lerFiscal, listarCodigos } from "@/lib/fiscal-servidor";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  calcularImpostos,
  enderecoEmLinha,
  faltasPessoa,
  formatoDoCliente,
  formatarDocumento,
  lerPessoa,
  montarDiscriminacao,
  type Pessoa,
} from "@/lib/fiscal";
import { formatarDinheiro } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { NOME_CLIENTE } from "@/lib/tipos";
import { BotaoCopiar, FormNota } from "./form-nota";
import { TesteEmissao } from "./teste-emissao";
import { EmissaoNota, type NotaRegistrada } from "./emissao-nota";
import { AvisoCertificado } from "../../../situacao-certificado";
import { emissaoLigada, situacaoCertificado } from "@/lib/nfse-servidor";

export const maxDuration = 60; // a Prefeitura pode demorar (teste, emissão, consulta e cancelamento)

const pct = (v: number) => `${String(v).replace(".", ",")}%`;
const valorCopia = (v: number) => v.toFixed(2).replace(".", ",");

// Dados da nota fiscal de serviço do orçamento + prévia para conferir ou copiar no site da Prefeitura.
export default async function NotaDoOrcamento({ params }: PageProps<"/orcamentos/[id]/nota">) {
  const acesso = await exigirTela("orcamentos");
  const { id } = await params;
  const [o, fiscal, codigos] = await Promise.all([carregarOrcamento(id), lerFiscal(), listarCodigos()]);
  if (!o) notFound();

  // Sugestão: últimos tomador/destinatário usados em outro orçamento do mesmo cliente.
  const supabase = await criarClienteServidor();
  const { data: anteriores } = await supabase
    .from("orcamentos")
    .select("tomador, destinatario")
    .eq("cliente", o.cliente)
    .neq("id", o.id)
    .not("tomador", "is", null)
    .order("criado_em", { ascending: false })
    .limit(10);
  const sugestaoTomador = lerPessoa(anteriores?.[0]?.tomador);
  const sugestaoDestinatario = lerPessoa(anteriores?.find((a) => a.destinatario)?.destinatario);

  // Só o administrador vê o certificado, a emissão e o teste.
  const certificado = acesso.admin ? situacaoCertificado() : null;
  const { data: registros } = acesso.admin
    ? await supabase
        .from("notas_servico")
        .select("id, serie, numero_rps, situacao, numero_nfe, codigo_verificacao, mensagens, criado_em, emitida_em, cancelada_em")
        .eq("orcamento_id", o.id)
        .order("criado_em", { ascending: false })
    : { data: [] };
  const notas: NotaRegistrada[] = (registros ?? []).map((n) => ({
    id: n.id as string,
    serie: n.serie as string,
    numeroRps: Number(n.numero_rps),
    situacao: n.situacao as NotaRegistrada["situacao"],
    numeroNfe: n.numero_nfe == null ? null : Number(n.numero_nfe),
    codigoVerificacao: (n.codigo_verificacao as string | null) ?? null,
    mensagens: Array.isArray(n.mensagens) ? (n.mensagens as NotaRegistrada["mensagens"]) : [],
    criadoEm: n.criado_em as string,
    emitidaEm: (n.emitida_em as string | null) ?? null,
    canceladaEm: (n.cancelada_em as string | null) ?? null,
  }));
  const codigo = codigos.find((c) => c.codigo === o.codigoServico);
  const impostos = calcularImpostos(o.total, fiscal);
  const discriminacao = montarDiscriminacao(o, fiscal, formatoDoCliente(o.cliente));

  const faltas = [
    ...(o.codigoServico ? [] : ["Código do serviço"]),
    ...faltasPessoa(o.tomador, "Tomador"),
    ...(o.destinatario ? faltasPessoa(o.destinatario, "Destinatário") : []),
    ...(fiscal.prestadorInscricaoMunicipal ? [] : ["Inscrição municipal (CCM) do prestador — em Configurações"]),
    ...(o.total > 0 ? [] : ["Valor do orçamento é zero"]),
  ];

  return (
    <div className="space-y-5">
      <Link href={`/orcamentos/${o.id}`} className="inline-flex items-center gap-1 text-sm text-suave hover:text-texto">
        <ArrowLeft size={16} /> Voltar ao orçamento
      </Link>

      <header className="rounded-2xl border border-borda bg-painel p-5">
        <p className="text-sm font-semibold text-marca">
          Nota fiscal · Orçamento Nº {o.numero} · {NOME_CLIENTE[o.cliente]}
        </p>
        <p className="text-2xl font-bold tracking-widest">{formatarPlaca(o.placa)}</p>
        <p className="text-sm text-suave">
          {o.os ? `OS ${o.os} · ` : ""}Valor {formatarDinheiro(o.total)}
          {o.notaFiscal ? ` · já tem nota: ${o.notaFiscal}` : ""}
        </p>
      </header>

      <section className="rounded-2xl border border-borda bg-painel p-4 sm:p-5">
        <h2 className="mb-3 font-semibold">Dados da nota</h2>
        <FormNota
          id={o.id}
          codigos={codigos.filter((c) => c.ativo || c.codigo === o.codigoServico)}
          codigoInicial={o.codigoServico ?? ""}
          tomador={o.tomador}
          destinatario={o.destinatario}
          sugestaoTomador={sugestaoTomador}
          sugestaoDestinatario={sugestaoDestinatario}
        />
      </section>

      <section className="space-y-4 rounded-2xl border border-borda bg-painel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Prévia da nota (Nota Paulistana)</h2>
          {faltas.length === 0 ? (
            <span className="inline-flex items-center gap-1 text-sm text-green-400">
              <CheckCircle2 size={16} /> Tudo preenchido
            </span>
          ) : null}
        </div>

        {faltas.length > 0 && (
          <div className="rounded-xl border border-yellow-500/40 bg-yellow-500/10 p-3 text-sm text-yellow-400">
            <p className="mb-1 flex items-center gap-1 font-semibold">
              <AlertTriangle size={16} /> Falta preencher
            </p>
            <ul className="list-inside list-disc">
              {faltas.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-3 lg:grid-cols-3">
          <BlocoPrevia titulo="Prestador">
            <Linha rotulo="CNPJ" valor={formatarDocumento(fiscal.prestadorDocumento)} copiar={fiscal.prestadorDocumento} />
            <Linha rotulo="Razão social" valor={fiscal.prestadorRazao} />
            <Linha rotulo="Inscrição municipal" valor={fiscal.prestadorInscricaoMunicipal || "—"} />
          </BlocoPrevia>
          <PessoaPrevia titulo="Tomador" p={o.tomador} />
          <PessoaPrevia
            titulo={o.destinatario ? "Destinatário" : "Destinatário (igual ao tomador)"}
            p={o.destinatario ?? o.tomador}
          />
        </div>

        <BlocoPrevia titulo="Serviço e tributos">
          <Linha
            rotulo="Código do serviço"
            valor={codigo ? `${codigo.codigo} · ${codigo.descricao}` : "—"}
            copiar={codigo?.codigo}
          />
          <Linha rotulo="Código NBS" valor={fiscal.nbs} copiar={fiscal.nbs} />
          <Linha rotulo="Classificação tributária" valor={fiscal.classificacaoTributaria} copiar={fiscal.classificacaoTributaria} />
          <Linha rotulo="Indicador de operação" valor={fiscal.indicadorOperacao} copiar={fiscal.indicadorOperacao} />
          <Linha rotulo="Valor dos serviços" valor={formatarDinheiro(impostos.valorServicos)} copiar={valorCopia(impostos.valorServicos)} />
          <Linha rotulo={`ISS (${pct(fiscal.issAliquota)})`} valor={formatarDinheiro(impostos.iss)} />
          <Linha rotulo="Base do IBS/CBS (sem o ISS)" valor={formatarDinheiro(impostos.baseIbsCbs)} />
          <Linha rotulo={`IBS (${pct(fiscal.ibsAliquota)})`} valor={formatarDinheiro(impostos.ibs)} />
          <Linha rotulo={`CBS (${pct(fiscal.cbsAliquota)})`} valor={formatarDinheiro(impostos.cbs)} />
        </BlocoPrevia>

        <div className="rounded-xl border border-borda p-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Discriminação dos serviços</h3>
            <BotaoCopiar texto={discriminacao} rotulo="Copiar discriminação" />
          </div>
          <pre className="whitespace-pre-wrap rounded-lg bg-fundo p-3 font-mono text-sm">{discriminacao}</pre>
        </div>
      </section>

      {certificado && (
        <section className="space-y-3 rounded-2xl border border-borda bg-painel p-4 sm:p-5">
          <h2 className="font-semibold">Emitir nota fiscal</h2>
          <EmissaoNota
            id={o.id}
            ligada={emissaoLigada()}
            liberado={certificado.estado === "ok" && certificado.dias >= 0 && faltas.length === 0}
            notas={notas}
            ccm={fiscal.prestadorInscricaoMunicipal}
            tomador={o.tomador?.razao ?? ""}
            valor={o.total}
            notaAnotada={o.notaFiscal?.trim() || null}
          />
          {faltas.length > 0 && <p className="text-xs text-suave">Preencha o que falta na prévia para liberar a emissão.</p>}
        </section>
      )}

      {certificado && (
        <section className="space-y-3 rounded-2xl border border-borda bg-painel p-4 sm:p-5">
          <h2 className="font-semibold">Testar emissão na Prefeitura</h2>
          <p className="text-sm text-suave">
            A Prefeitura confere a nota inteira e diz se aceitaria. Nenhuma nota é gerada.
          </p>
          <AvisoCertificado c={certificado} />
          <TesteEmissao id={o.id} liberado={certificado.estado === "ok" && certificado.dias >= 0 && faltas.length === 0} />
          {faltas.length > 0 && <p className="text-xs text-suave">Preencha o que falta na prévia para liberar o teste.</p>}
        </section>
      )}
    </div>
  );
}

function BlocoPrevia({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-borda p-3">
      <h3 className="mb-2 text-sm font-semibold">{titulo}</h3>
      <dl className="space-y-1.5 text-sm">{children}</dl>
    </div>
  );
}

function Linha({ rotulo, valor, copiar }: { rotulo: string; valor: string; copiar?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2">
      <dt className="text-suave">{rotulo}:</dt>
      <dd className="font-medium">{valor}</dd>
      {copiar && <BotaoCopiar texto={copiar} />}
    </div>
  );
}

function PessoaPrevia({ titulo, p }: { titulo: string; p: Pessoa | null }) {
  return (
    <BlocoPrevia titulo={titulo}>
      {!p ? (
        <p className="text-suave">Não preenchido.</p>
      ) : (
        <>
          <Linha rotulo="CNPJ/CPF" valor={formatarDocumento(p.documento) || "—"} copiar={p.documento || undefined} />
          <Linha rotulo="Razão social" valor={p.razao || "—"} copiar={p.razao || undefined} />
          {p.email && <Linha rotulo="E-mail" valor={p.email} />}
          <Linha rotulo="Endereço" valor={enderecoEmLinha(p) || "—"} />
        </>
      )}
    </BlocoPrevia>
  );
}
