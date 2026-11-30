"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { normalizarPlaca } from "@/lib/placa";

// Caixa "Buscar placa" que esconde, na hora, as linhas de uma lista/tabela que não batem com o que foi digitado.
// Cada linha filtrável precisa ter o atributo data-placa="ABC1D23" e estar dentro do elemento com o id "alvo".
export function FiltroPlaca({ alvo, total }: { alvo: string; total: number }) {
  const [texto, setTexto] = useState("");
  const [visiveis, setVisiveis] = useState(total);

  function filtrar(t: string) {
    setTexto(t.toUpperCase());
    const busca = normalizarPlaca(t);
    let n = 0;
    document.querySelectorAll<HTMLElement>(`#${alvo} [data-placa]`).forEach((el) => {
      const mostra = !busca || (el.dataset.placa ?? "").includes(busca);
      el.hidden = !mostra;
      if (mostra) n++;
    });
    setVisiveis(n);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex w-full max-w-xs items-center rounded-lg border border-borda bg-painel focus-within:border-marca">
        <Search size={16} className="ml-3 shrink-0 text-suave" />
        <input
          value={texto}
          onChange={(e) => filtrar(e.target.value)}
          placeholder="Buscar placa"
          autoCapitalize="characters"
          autoComplete="off"
          aria-label="Buscar placa"
          className="w-full bg-transparent px-3 py-2 text-sm uppercase outline-none placeholder:normal-case"
        />
      </div>
      {texto && (
        <span className="text-sm text-suave">
          {visiveis} de {total} {visiveis === 1 ? "linha" : "linhas"}
        </span>
      )}
    </div>
  );
}
