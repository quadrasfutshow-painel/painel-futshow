"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { agoraParaInput, dataSP, formatarDinheiro } from "@/lib/datas";
import { alterarDiaria, registrarSaida } from "../actions";

type Modo = null | "saida" | "diaria";

export function AcoesEstadia({
  estadiaId,
  placa,
  entradaDia,
  diariaAtual,
  servicoPendente = false,
  podeAlterarDiaria = true,
}: {
  podeAlterarDiaria?: boolean; // só quem pode ver valores
  estadiaId: string;
  placa: string;
  entradaDia: string;
  diariaAtual: number | null;
  servicoPendente?: boolean; // orçamento aprovado ainda em oficina
}) {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>(null);
  const [enviando, iniciar] = useTransition();
  const [erro, setErro] = useState("");

  const [saida, setSaida] = useState("");
  const [como, setComo] = useState("");
  const [condutor, setCondutor] = useState("");

  const [valor, setValor] = useState("");
  const [aPartirDe, setAPartirDe] = useState("");

  function abrir(m: Modo) {
    setErro("");
    setModo(m);
    if (m === "saida") setSaida(agoraParaInput());
    if (m === "diaria") {
      setAPartirDe(dataSP());
      setValor(diariaAtual ? diariaAtual.toFixed(2).replace(".", ",") : "");
    }
  }

  function confirmarSaida() {
    setErro("");
    if (!como.trim()) return setErro("Informe como o carro saiu.");
    iniciar(async () => {
      const r = await registrarSaida(estadiaId, placa, { saida, como, condutor });
      if (!r.ok) return setErro(r.erro);
      setModo(null);
      router.refresh();
    });
  }

  function confirmarDiaria() {
    setErro("");
    const numero = Number(valor.replace(/\./g, "").replace(",", "."));
    if (!valor || !Number.isFinite(numero) || numero <= 0) return setErro("Informe o novo valor da diária.");
    iniciar(async () => {
      const r = await alterarDiaria(estadiaId, placa, numero, aPartirDe);
      if (!r.ok) return setErro(r.erro);
      setModo(null);
      router.refresh();
    });
  }

  const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2.5 outline-none focus:border-marca";

  if (modo === null) {
    return (
      <div className="mt-4 flex flex-wrap gap-2 border-t border-borda pt-4">
        <button
          onClick={() => abrir("saida")}
          className="rounded-lg bg-marca px-4 py-2.5 font-semibold text-black hover:bg-marca-forte"
        >
          Registrar saída
        </button>
        {podeAlterarDiaria && (
          <button
            onClick={() => abrir("diaria")}
            className="rounded-lg border border-borda px-4 py-2.5 text-sm hover:border-marca"
          >
            Alterar diária
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3 border-t border-borda pt-4">
      {modo === "saida" ? (
        <>
          <p className="font-semibold">Registrar saída</p>
          {servicoPendente && (
            <p className="rounded-lg border border-marca/40 bg-marca/10 p-3 text-sm text-marca">
              Atenção: este carro ainda está na Oficina (serviço não concluído). Confira antes de liberar a saída.
            </p>
          )}
          <div>
            <label htmlFor={`saida-${estadiaId}`} className="mb-1 block text-sm text-suave">
              Data e hora da saída *
            </label>
            <input
              id={`saida-${estadiaId}`}
              type="datetime-local"
              value={saida}
              onChange={(e) => setSaida(e.target.value)}
              className={campo}
            />
          </div>
          <div>
            <label htmlFor={`como-${estadiaId}`} className="mb-1 block text-sm text-suave">
              Como o carro saiu *
            </label>
            <textarea
              id={`como-${estadiaId}`}
              value={como}
              onChange={(e) => setComo(e.target.value)}
              rows={2}
              placeholder="Ex.: rodando, retirado pelo motorista da transportadora"
              className={campo}
            />
          </div>
          <div>
            <label htmlFor={`condutor-${estadiaId}`} className="mb-1 block text-sm text-suave">
              Condutor (opcional)
            </label>
            <input
              id={`condutor-${estadiaId}`}
              value={condutor}
              onChange={(e) => setCondutor(e.target.value)}
              className={campo}
            />
          </div>
        </>
      ) : (
        <>
          <p className="font-semibold">Alterar diária</p>
          <p className="text-xs text-suave">
            {diariaAtual ? `Valor atual: ${formatarDinheiro(diariaAtual)}. ` : ""}O novo valor vale a partir da data
            escolhida; os dias anteriores continuam com o valor antigo.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`valor-${estadiaId}`} className="mb-1 block text-sm text-suave">
                Novo valor *
              </label>
              <div className="flex items-center rounded-lg border border-borda bg-fundo focus-within:border-marca">
                <span className="pl-3 text-suave">R$</span>
                <input
                  id={`valor-${estadiaId}`}
                  inputMode="decimal"
                  value={valor}
                  onChange={(e) => setValor(e.target.value.replace(/[^0-9,.]/g, ""))}
                  placeholder="0,00"
                  className="w-full bg-transparent px-2 py-2.5 outline-none"
                />
              </div>
            </div>
            <div>
              <label htmlFor={`desde-${estadiaId}`} className="mb-1 block text-sm text-suave">
                A partir de *
              </label>
              <input
                id={`desde-${estadiaId}`}
                type="date"
                value={aPartirDe}
                min={entradaDia}
                max={dataSP()}
                onChange={(e) => setAPartirDe(e.target.value)}
                className={campo}
              />
            </div>
          </div>
        </>
      )}

      {erro && (
        <p role="alert" className="text-sm text-perigo">
          {erro}
        </p>
      )}

      <div className="flex gap-2">
        <button
          onClick={modo === "saida" ? confirmarSaida : confirmarDiaria}
          disabled={enviando}
          className="flex-1 rounded-lg bg-marca py-2.5 font-semibold text-black hover:bg-marca-forte disabled:opacity-60"
        >
          {enviando ? "Salvando..." : modo === "saida" ? "Confirmar saída" : "Salvar novo valor"}
        </button>
        <button
          onClick={() => setModo(null)}
          disabled={enviando}
          className="rounded-lg border border-borda px-4 text-sm text-suave hover:text-texto"
        >
          Voltar
        </button>
      </div>
    </div>
  );
}
