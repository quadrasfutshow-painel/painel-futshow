"use client";

import { useState } from "react";
import { formatarPlaca, normalizarPlaca } from "@/lib/placa";

export type OpcaoPlaca = { estadiaId: string; placa: string };

// Campo para DIGITAR a placa (em vez de procurar numa lista de centenas de carros).
// Mostra sugestões enquanto digita; quando a placa digitada é de um carro da lista, já fica escolhida.
export function CampoPlaca({
  id,
  veiculos,
  valor,
  aoEscolher,
  desativado,
  className,
  aviso = "Essa placa não está entre os carros aprovados no pátio.",
}: {
  id?: string;
  veiculos: OpcaoPlaca[];
  valor: string; // estadiaId escolhida ("" = nenhuma)
  aoEscolher: (estadiaId: string) => void;
  desativado?: boolean;
  className?: string;
  aviso?: string; // mensagem quando a placa digitada não está na lista
}) {
  const inicial = veiculos.find((v) => v.estadiaId === valor)?.placa ?? "";
  const [texto, setTexto] = useState(inicial ? formatarPlaca(inicial) : "");
  const [aberto, setAberto] = useState(false);

  const busca = normalizarPlaca(texto);
  const sugestoes = busca ? veiculos.filter((v) => v.placa.includes(busca)).slice(0, 8) : [];
  const escolhido = veiculos.find((v) => v.estadiaId === valor);
  const naoEncontrada = busca.length >= 7 && !veiculos.some((v) => v.placa === busca);

  function digitar(t: string) {
    setTexto(t.toUpperCase());
    setAberto(true);
    const exato = veiculos.find((v) => v.placa === normalizarPlaca(t));
    aoEscolher(exato ? exato.estadiaId : "");
  }

  function escolher(v: OpcaoPlaca) {
    setTexto(formatarPlaca(v.placa));
    setAberto(false);
    aoEscolher(v.estadiaId);
  }

  return (
    <div className="relative">
      <input
        id={id}
        value={texto}
        onChange={(e) => digitar(e.target.value)}
        onFocus={() => setAberto(true)}
        onBlur={() => setTimeout(() => setAberto(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !escolhido && sugestoes.length === 1) {
            e.preventDefault();
            escolher(sugestoes[0]);
          }
        }}
        disabled={desativado}
        placeholder="Digite a placa"
        autoComplete="off"
        maxLength={8}
        className={`${className ?? ""} uppercase`}
      />
      {aberto && !escolhido && sugestoes.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-borda bg-painel shadow-lg">
          {sugestoes.map((v) => (
            <li key={v.estadiaId}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => escolher(v)}
                className="w-full px-3 py-2 text-left font-bold tracking-wider hover:bg-painel-2 hover:text-marca"
              >
                {formatarPlaca(v.placa)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {escolhido && <p className="mt-1 text-xs text-green-400">Placa encontrada no pátio.</p>}
      {naoEncontrada && <p className="mt-1 text-xs text-perigo">{aviso}</p>}
    </div>
  );
}
