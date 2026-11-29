"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Config } from "@/lib/config";
import { salvarConfig } from "./actions";

export function FormRegras({ atual }: { atual: Config }) {
  const router = useRouter();
  const [salvando, iniciar] = useTransition();
  const [carencia, setCarencia] = useState(String(atual.carencia));
  const [alerta, setAlerta] = useState(String(atual.alertaDias));
  const [confirmar, setConfirmar] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  const novo = { carencia: Number(carencia), alertaDias: Number(alerta) };
  const mudouCarencia = novo.carencia !== atual.carencia;
  const mudou = mudouCarencia || novo.alertaDias !== atual.alertaDias;

  function salvar() {
    if (mudouCarencia && !confirmar) return setConfirmar(true);
    setMsg(null);
    iniciar(async () => {
      const r = await salvarConfig(novo);
      setConfirmar(false);
      if (!r.ok) return setMsg({ ok: false, texto: r.erro });
      setMsg({ ok: true, texto: "Configurações salvas." });
      router.refresh();
    });
  }

  const campo = "w-24 rounded-xl border border-borda bg-painel-2 px-3 py-2 text-right";

  return (
    <div className="space-y-4">
      <label className="flex flex-wrap items-center justify-between gap-3">
        <span>
          <span className="block font-medium">Carência</span>
          <span className="text-sm text-suave">Dias grátis no começo de cada estadia (vale também quando o carro volta).</span>
        </span>
        <span className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            max={30}
            inputMode="numeric"
            value={carencia}
            onChange={(e) => {
              setCarencia(e.target.value);
              setConfirmar(false);
            }}
            className={campo}
          />
          <span className="text-sm text-suave">dias</span>
        </span>
      </label>

      <label className="flex flex-wrap items-center justify-between gap-3">
        <span>
          <span className="block font-medium">Aviso de carro parado</span>
          <span className="text-sm text-suave">Mostra &quot;há mais de X dias&quot; no Dashboard e na Posição do pátio.</span>
        </span>
        <span className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={365}
            inputMode="numeric"
            value={alerta}
            onChange={(e) => setAlerta(e.target.value)}
            className={campo}
          />
          <span className="text-sm text-suave">dias</span>
        </span>
      </label>

      {confirmar && (
        <div className="rounded-xl border border-yellow-500/40 bg-yellow-500/10 p-3 text-sm text-yellow-400">
          Mudar a carência de <b>{atual.carencia}</b> para <b>{novo.carencia}</b> dia(s) recalcula a prévia do mês e os meses
          ainda sem fechamento gerado. Fechamentos já gerados não mudam. Clique em <b>Confirmar e salvar</b> para continuar.
        </div>
      )}

      {msg && <p className={`text-sm ${msg.ok ? "text-green-400" : "text-perigo"}`}>{msg.texto}</p>}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={salvar}
          disabled={!mudou || salvando}
          className="rounded-xl bg-marca px-4 py-2 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
        >
          {salvando ? "Salvando..." : confirmar ? "Confirmar e salvar" : "Salvar"}
        </button>
        {mudou && (
          <button
            type="button"
            onClick={() => {
              setCarencia(String(atual.carencia));
              setAlerta(String(atual.alertaDias));
              setConfirmar(false);
            }}
            className="rounded-xl border border-borda px-4 py-2 text-sm"
          >
            Desfazer
          </button>
        )}
      </div>
    </div>
  );
}
