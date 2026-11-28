"use client";

import { useActionState } from "react";
import { trocarSenha, type EstadoTroca } from "@/app/login/actions";

const inicial: EstadoTroca = {};
const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2.5 text-base outline-none focus:border-marca";

export function FormTrocarSenha() {
  const [estado, acao, enviando] = useActionState(trocarSenha, inicial);
  return (
    <form action={acao} className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm text-suave">Nova senha (mínimo 8 caracteres)</span>
        <input name="senha" type="password" autoComplete="new-password" required minLength={8} className={campo} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm text-suave">Repita a nova senha</span>
        <input name="confirma" type="password" autoComplete="new-password" required minLength={8} className={campo} />
      </label>
      {estado.erro && (
        <p role="alert" className="text-sm text-perigo">
          {estado.erro}
        </p>
      )}
      <button
        disabled={enviando}
        className="w-full rounded-lg bg-marca py-2.5 font-semibold text-black hover:bg-marca-forte disabled:opacity-60"
      >
        {enviando ? "Salvando..." : "Salvar senha e entrar"}
      </button>
    </form>
  );
}
