"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Resultado, SituacaoOrcamento } from "@/lib/tipos";
import { aprovarOrcamento, cancelarOrcamento, concluirServico, marcarPago } from "../actions";

// Botões de cada etapa: aberto → aprovado (oficina) → concluído → pago; ou cancelar.
export function AcoesOrcamento({ id, situacao }: { id: string; situacao: SituacaoOrcamento }) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");

  function executar(acao: () => Promise<Resultado>) {
    setErro("");
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) return setErro(r.erro);
      setCancelando(false);
      router.refresh();
    });
  }

  if (situacao === "pago" || situacao === "cancelado") return null;

  const principal = {
    aberto: { texto: "Aprovar orçamento (enviar para a oficina)", acao: () => aprovarOrcamento(id) },
    aprovado: { texto: "Serviço concluído", acao: () => concluirServico(id) },
    concluido: { texto: "Marcar como pago", acao: () => marcarPago(id) },
  }[situacao];
  const podeCancelar = situacao === "aberto" || situacao === "aprovado";

  return (
    <div className="space-y-3 rounded-2xl border border-borda bg-painel p-4">
      {!cancelando ? (
        <>
          <button
            onClick={() => executar(principal.acao)}
            disabled={enviando}
            className="w-full rounded-lg bg-marca py-3 font-semibold text-black hover:bg-marca-forte disabled:opacity-60"
          >
            {enviando ? "Salvando..." : principal.texto}
          </button>
          {podeCancelar && (
            <button
              onClick={() => {
                setErro("");
                setCancelando(true);
              }}
              className="w-full py-1 text-sm text-suave hover:text-perigo"
            >
              Cancelar orçamento
            </button>
          )}
        </>
      ) : (
        <>
          <label htmlFor="motivo" className="block text-sm text-suave">
            Motivo do cancelamento *
          </label>
          <textarea
            id="motivo"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            rows={2}
            placeholder="Ex.: cliente não aprovou"
            className="w-full rounded-lg border border-borda bg-fundo px-3 py-2 outline-none focus:border-marca"
          />
          <button
            onClick={() => executar(() => cancelarOrcamento(id, motivo))}
            disabled={enviando}
            className="w-full rounded-lg border border-perigo py-3 font-semibold text-perigo hover:bg-perigo/10 disabled:opacity-60"
          >
            {enviando ? "Cancelando..." : "Confirmar cancelamento"}
          </button>
          <button onClick={() => setCancelando(false)} className="w-full py-1 text-sm text-suave">
            Voltar
          </button>
        </>
      )}
      {erro && (
        <p role="alert" className="text-sm text-perigo">
          {erro}
        </p>
      )}
    </div>
  );
}
