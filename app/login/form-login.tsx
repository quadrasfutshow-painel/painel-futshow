"use client";

import { useActionState } from "react";
import { entrar, type EstadoLogin } from "./actions";

const estadoInicial: EstadoLogin = {};

export function FormLogin() {
  const [estado, acao, enviando] = useActionState(entrar, estadoInicial);

  return (
    <form action={acao} className="space-y-4">
      <div>
        <label htmlFor="email" className="mb-1 block text-sm text-suave">
          Usuário ou e-mail
        </label>
        <input
          id="email"
          name="email"
          type="text"
          autoCapitalize="none"
          autoComplete="username"
          required
          className="w-full rounded-lg border border-borda bg-fundo px-3 py-2.5 text-base outline-none focus:border-marca"
        />
      </div>
      <div>
        <label htmlFor="senha" className="mb-1 block text-sm text-suave">
          Senha
        </label>
        <input
          id="senha"
          name="senha"
          type="password"
          autoComplete="current-password"
          required
          className="w-full rounded-lg border border-borda bg-fundo px-3 py-2.5 text-base outline-none focus:border-marca"
        />
      </div>

      {estado.erro && (
        <p role="alert" className="text-sm text-perigo">
          {estado.erro}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-lg bg-marca py-2.5 font-semibold text-black transition hover:bg-marca-forte disabled:opacity-60"
      >
        {enviando ? "Entrando..." : "Entrar"}
      </button>
    </form>
  );
}
