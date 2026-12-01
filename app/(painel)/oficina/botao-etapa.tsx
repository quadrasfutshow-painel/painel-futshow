"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { mudarSituacao } from "../orcamentos/actions";
import type { SituacaoOrcamento } from "@/lib/tipos";

export function BotaoEtapa({ id, para, texto }: { id: string; para: SituacaoOrcamento; texto: string }) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState("");

  function executar() {
    setErro("");
    iniciar(async () => {
      const r = await mudarSituacao(id, para);
      if (!r.ok) return setErro(r.erro);
      setConfirmar(false);
      router.refresh();
    });
  }

  return (
    <div>
      {!confirmar ? (
        <button
          onClick={() => setConfirmar(true)}
          className="w-full rounded-lg bg-marca py-2.5 font-semibold text-black hover:bg-marca-forte"
        >
          {texto}
        </button>
      ) : (
        <div className="flex gap-2">
          <button
            onClick={executar}
            disabled={enviando}
            className="flex-1 rounded-lg bg-marca py-2.5 font-semibold text-black hover:bg-marca-forte disabled:opacity-60"
          >
            {enviando ? "Salvando..." : "Confirmar"}
          </button>
          <button
            onClick={() => setConfirmar(false)}
            disabled={enviando}
            className="rounded-lg border border-borda px-3 text-sm text-suave hover:text-texto"
          >
            Voltar
          </button>
        </div>
      )}
      {erro && (
        <p role="alert" className="mt-1 text-sm text-perigo">
          {erro}
        </p>
      )}
    </div>
  );
}
