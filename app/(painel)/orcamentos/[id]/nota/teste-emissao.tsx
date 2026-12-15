"use client";

import { useState, useTransition } from "react";
import { testarNota, type RespostaTeste } from "./actions";

// Manda a nota para a operação de TESTE da Prefeitura: ela confere tudo e não gera nota nenhuma.
export function TesteEmissao({ id, liberado }: { id: string; liberado: boolean }) {
  const [enviando, iniciar] = useTransition();
  const [r, setR] = useState<RespostaTeste | null>(null);

  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={!liberado || enviando}
        onClick={() => {
          setR(null);
          iniciar(async () => {
            try {
              setR(await testarNota(id));
            } catch {
              setR({ ok: false, erro: "O teste demorou demais ou foi interrompido. Tente de novo." });
            }
          });
        }}
        className="rounded-lg border border-marca px-6 py-2.5 font-semibold text-marca hover:bg-marca/10 disabled:opacity-40"
      >
        {enviando ? "Testando na Prefeitura..." : "Testar emissão"}
      </button>

      {r && !r.ok && (
        <p role="alert" className="text-sm text-perigo">
          {r.erro}
        </p>
      )}
      {r?.ok && (
        <div role="status" className="space-y-2 rounded-xl border border-borda p-3 text-sm">
          <p className={`font-semibold ${r.retorno.sucesso ? "text-green-400" : "text-perigo"}`}>
            {r.retorno.sucesso ? "A Prefeitura aceitaria esta nota." : "A Prefeitura recusaria esta nota."}{" "}
            <span className="font-normal text-suave">Foi só um teste: nenhuma nota foi gerada.</span>
          </p>
          {[...r.retorno.erros.map((e) => ({ ...e, tipo: "Erro" })), ...r.retorno.alertas.map((e) => ({ ...e, tipo: "Aviso" }))].map((e, n) => (
            <p key={n} className={e.tipo === "Erro" ? "text-perigo" : "text-yellow-400"}>
              {e.tipo} {e.codigo}: {e.descricao}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
