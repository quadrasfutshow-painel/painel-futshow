"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatarDocumento, soNumeros, type ConfigFiscal } from "@/lib/fiscal";
import { lerValor } from "@/lib/valores";
import type { CodigoServico } from "@/lib/fiscal-servidor";
import { ativarCodigo, salvarCodigo, salvarFiscal } from "./actions-fiscal";

const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2 outline-none focus:border-marca";
const pct = (v: number) => String(v).replace(".", ",");

// Dados fixos da nota (prestador, alíquotas, códigos) — Configurações > Nota fiscal.
export function FormFiscal({ atual }: { atual: ConfigFiscal }) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [f, setF] = useState({
    ...atual,
    prestadorDocumento: formatarDocumento(atual.prestadorDocumento),
    iss: pct(atual.issAliquota),
    ibs: pct(atual.ibsAliquota),
    cbs: pct(atual.cbsAliquota),
  });
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const mudar = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    iniciar(async () => {
      const r = await salvarFiscal({
        prestadorDocumento: f.prestadorDocumento,
        prestadorRazao: f.prestadorRazao,
        prestadorInscricaoMunicipal: f.prestadorInscricaoMunicipal,
        issAliquota: lerValor(f.iss),
        ibsAliquota: lerValor(f.ibs),
        cbsAliquota: lerValor(f.cbs),
        nbs: soNumeros(f.nbs),
        classificacaoTributaria: soNumeros(f.classificacaoTributaria),
        indicadorOperacao: soNumeros(f.indicadorOperacao),
        textoFinal: f.textoFinal,
      });
      setAviso(r.ok ? { ok: true, texto: "Salvo." } : { ok: false, texto: r.erro });
      if (r.ok) router.refresh();
    });
  }

  const Campo = ({ k, rotulo, ajuda, classe = "" }: { k: keyof typeof f; rotulo: string; ajuda?: string; classe?: string }) => (
    <label className={`text-sm ${classe}`}>
      <span className="mb-1 block text-suave">{rotulo}</span>
      <input value={String(f[k])} onChange={(e) => mudar(k, e.target.value)} className={campo} />
      {ajuda && <span className="mt-0.5 block text-xs text-suave">{ajuda}</span>}
    </label>
  );

  return (
    <form onSubmit={salvar} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {Campo({ k: "prestadorDocumento", rotulo: "CNPJ do prestador (quem emite)" })}
        {Campo({ k: "prestadorRazao", rotulo: "Razão social do prestador" })}
        {Campo({ k: "prestadorInscricaoMunicipal", rotulo: "Inscrição municipal (CCM)", ajuda: "Necessária para a emissão automática." })}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {Campo({ k: "iss", rotulo: "ISS (%)" })}
        {Campo({ k: "ibs", rotulo: "IBS (%)", ajuda: "Sobre o valor sem o ISS." })}
        {Campo({ k: "cbs", rotulo: "CBS (%)", ajuda: "Sobre o valor sem o ISS." })}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {Campo({ k: "nbs", rotulo: "Código NBS" })}
        {Campo({ k: "classificacaoTributaria", rotulo: "Código de classificação tributária" })}
        {Campo({ k: "indicadorOperacao", rotulo: "Indicador de operação" })}
      </div>
      <label className="block text-sm">
        <span className="mb-1 block text-suave">Texto no fim da discriminação (opcional)</span>
        <textarea
          value={f.textoFinal}
          onChange={(e) => mudar("textoFinal", e.target.value)}
          rows={3}
          placeholder="Ex.: dados para pagamento"
          className={campo}
        />
      </label>
      <div className="flex items-center gap-3">
        <button
          disabled={enviando}
          className="rounded-lg bg-marca px-6 py-2.5 font-semibold text-black hover:bg-marca-forte disabled:opacity-60"
        >
          {enviando ? "Salvando..." : "Salvar dados da nota"}
        </button>
        {aviso && (
          <span role="status" className={`text-sm ${aviso.ok ? "text-green-400" : "text-perigo"}`}>
            {aviso.texto}
          </span>
        )}
      </div>
    </form>
  );
}

// Lista de códigos de serviço da Prefeitura (cada orçamento escolhe um).
export function CodigosServico({ codigos }: { codigos: CodigoServico[] }) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [codigo, setCodigo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [erro, setErro] = useState("");

  function executar(acao: () => Promise<{ ok: boolean; erro?: string }>, limpar = false) {
    setErro("");
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) return setErro(r.erro ?? "Erro.");
      if (limpar) {
        setCodigo("");
        setDescricao("");
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-borda rounded-xl border border-borda">
        {codigos.length === 0 && <li className="px-3 py-2 text-sm text-suave">Nenhum código cadastrado.</li>}
        {codigos.map((c) => (
          <li key={c.codigo} className={`flex items-center gap-3 px-3 py-2 text-sm ${c.ativo ? "" : "opacity-50"}`}>
            <span className="w-16 font-semibold">{c.codigo}</span>
            <span className="flex-1">{c.descricao}</span>
            <button
              type="button"
              disabled={enviando}
              onClick={() => executar(() => ativarCodigo(c.codigo, !c.ativo))}
              className="text-xs text-suave hover:text-texto"
            >
              {c.ativo ? "Desativar" : "Ativar"}
            </button>
          </li>
        ))}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          executar(() => salvarCodigo(codigo, descricao), true);
        }}
        className="grid gap-2 sm:grid-cols-[8rem_1fr_auto]"
      >
        <input
          aria-label="Código do serviço"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          placeholder="Código (5 números)"
          inputMode="numeric"
          className={campo}
        />
        <input
          aria-label="Descrição do código"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          placeholder="Descrição (ex.: lavagem de veículos)"
          className={campo}
        />
        <button
          disabled={enviando}
          className="rounded-lg border border-borda px-4 py-2 text-sm hover:border-marca disabled:opacity-60"
        >
          Adicionar / atualizar
        </button>
      </form>
      {erro && (
        <p role="alert" className="text-sm text-perigo">
          {erro}
        </p>
      )}
    </div>
  );
}
