"use client";

import { useState, useTransition } from "react";
import { diagnosticarNota, testarNota, type RespostaDiagnostico, type RespostaTeste } from "./actions";

// Manda a nota para a operação de TESTE da Prefeitura: ela confere tudo e não gera nota nenhuma.
export function TesteEmissao({ id, liberado }: { id: string; liberado: boolean }) {
  const [enviando, iniciar] = useTransition();
  const [r, setR] = useState<RespostaTeste | null>(null);
  const [diagnosticando, iniciarDiagnostico] = useTransition();
  const [d, setD] = useState<RespostaDiagnostico | null>(null);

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

      {/* Diagnóstico do erro 1999 (14/12/2026): várias versões da mesma nota, todas só em teste. */}
      <button
        type="button"
        disabled={!liberado || diagnosticando}
        onClick={() => {
          setD(null);
          iniciarDiagnostico(async () => {
            try {
              setD(await diagnosticarNota(id));
            } catch {
              setD({ ok: false, erro: "O diagnóstico demorou demais ou foi interrompido. Tente de novo." });
            }
          });
        }}
        className="block rounded-lg border border-borda px-4 py-2 text-sm text-suave hover:bg-white/5 disabled:opacity-40"
      >
        {diagnosticando ? "Testando versões..." : "Diagnóstico: testar várias versões"}
      </button>
      {d && !d.ok && (
        <p role="alert" className="text-sm text-perigo">
          {d.erro}
        </p>
      )}
      {d?.ok && (
        <ul role="status" className="space-y-2 rounded-xl border border-borda p-3 text-sm">
          {d.variantes.map((v) => (
            <li key={v.nome}>
              <span className="font-semibold">{v.nome}: </span>
              {!v.resultado.ok ? (
                <span className="text-perigo">{v.resultado.erro}</span>
              ) : v.resultado.retorno.sucesso ? (
                <span className="text-green-400">ACEITA</span>
              ) : (
                <span className="text-perigo">recusada</span>
              )}
              {v.resultado.ok &&
                [...v.resultado.retorno.erros, ...v.resultado.retorno.alertas].map((e, n) => (
                  <span key={n} className="block pl-3 text-xs text-suave">
                    {e.codigo}: {e.descricao}
                  </span>
                ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
