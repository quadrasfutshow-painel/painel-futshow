"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  COR_SITUACAO_ORCAMENTO,
  DICA_SITUACAO_ORCAMENTO,
  NOME_SITUACAO_ORCAMENTO,
  SITUACOES_ORCAMENTO,
  type SituacaoOrcamento,
} from "@/lib/tipos";
import { mudarSituacao, salvarNota } from "../actions";

// Situação: todas as opções, em qualquer ordem. Cancelar pede o motivo.
export function AcoesOrcamento({ id, situacao }: { id: string; situacao: SituacaoOrcamento }) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [escolhida, setEscolhida] = useState<SituacaoOrcamento | null>(null);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");

  function confirmar() {
    if (!escolhida) return;
    setErro("");
    iniciar(async () => {
      const r = await mudarSituacao(id, escolhida, motivo);
      if (!r.ok) return setErro(r.erro);
      setEscolhida(null);
      setMotivo("");
      router.refresh();
    });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-borda bg-painel p-4">
      <h2 className="font-semibold">Situação</h2>
      <div className="flex flex-wrap gap-2">
        {SITUACOES_ORCAMENTO.map((s) => (
          <button
            key={s}
            type="button"
            disabled={s === situacao || enviando}
            title={DICA_SITUACAO_ORCAMENTO[s]}
            onClick={() => {
              setErro("");
              setEscolhida(s);
            }}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              s === situacao
                ? `${COR_SITUACAO_ORCAMENTO[s]} border-transparent font-semibold`
                : s === escolhida
                  ? "border-marca text-marca"
                  : "border-borda text-suave hover:border-marca hover:text-texto"
            }`}
          >
            {NOME_SITUACAO_ORCAMENTO[s]}
          </button>
        ))}
      </div>

      {escolhida && (
        <div className="space-y-2 rounded-xl bg-fundo p-3">
          <p className="text-sm">
            Mudar para <span className="font-semibold">{NOME_SITUACAO_ORCAMENTO[escolhida]}</span>{" "}
            <span className="text-suave">({DICA_SITUACAO_ORCAMENTO[escolhida]})</span>?
          </p>
          {escolhida === "cancelado" && (
            <textarea
              aria-label="Motivo do cancelamento"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={2}
              placeholder="Motivo do cancelamento *"
              className="w-full rounded-lg border border-borda bg-painel px-3 py-2 outline-none focus:border-marca"
            />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={confirmar}
              disabled={enviando}
              className={`flex-1 rounded-lg py-2.5 font-semibold disabled:opacity-60 sm:flex-none sm:px-6 ${
                escolhida === "cancelado"
                  ? "border border-perigo text-perigo hover:bg-perigo/10"
                  : "bg-marca text-black hover:bg-marca-forte"
              }`}
            >
              {enviando ? "Salvando..." : "Confirmar"}
            </button>
            <button
              type="button"
              onClick={() => setEscolhida(null)}
              disabled={enviando}
              className="rounded-lg border border-borda px-4 text-sm text-suave hover:text-texto"
            >
              Voltar
            </button>
          </div>
        </div>
      )}
      {erro && (
        <p role="alert" className="text-sm text-perigo">
          {erro}
        </p>
      )}
    </section>
  );
}

// Nº da nota fiscal (emitida no site do governo), OS e "após dia 25": editáveis a qualquer momento.
export function DadosNota({
  id,
  notaFiscal,
  os,
  aposDia25,
}: {
  id: string;
  notaFiscal: string;
  os: string;
  aposDia25: boolean;
}) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [nf, setNf] = useState(notaFiscal);
  const [ordem, setOrdem] = useState(os);
  const [apos, setApos] = useState(aposDia25);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const mudou = nf !== notaFiscal || ordem !== os || apos !== aposDia25;

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    iniciar(async () => {
      const r = await salvarNota(id, { notaFiscal: nf, os: ordem, aposDia25: apos });
      if (!r.ok) return setAviso({ ok: false, texto: r.erro });
      setAviso({ ok: true, texto: "Salvo." });
      router.refresh();
    });
  }

  const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2 uppercase outline-none focus:border-marca";
  return (
    <form onSubmit={salvar} className="grid gap-3 rounded-2xl border border-borda bg-painel p-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
      <label className="text-sm">
        <span className="mb-1 block text-suave">Pedido / Nota fiscal</span>
        <input value={nf} onChange={(e) => setNf(e.target.value)} placeholder="Ex.: NF 5731" className={campo} />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-suave">OS</span>
        <input value={ordem} onChange={(e) => setOrdem(e.target.value)} placeholder="Ex.: 62078385" className={campo} />
      </label>
      <label className="flex items-center gap-2 pb-2 text-sm">
        <input type="checkbox" checked={apos} onChange={(e) => setApos(e.target.checked)} className="h-4 w-4 accent-marca" />
        Após dia 25
      </label>
      <div>
        <button
          disabled={!mudou || enviando}
          className="w-full rounded-lg bg-marca px-5 py-2 font-semibold text-black hover:bg-marca-forte disabled:opacity-40"
        >
          {enviando ? "Salvando..." : "Salvar"}
        </button>
        {aviso && (
          <p role="status" className={`mt-1 text-xs ${aviso.ok ? "text-green-400" : "text-perigo"}`}>
            {aviso.texto}
          </p>
        )}
      </div>
    </form>
  );
}
