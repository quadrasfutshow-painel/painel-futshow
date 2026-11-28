"use client";

import { Printer } from "lucide-react";

export function BotaoImprimir() {
  return (
    <button
      onClick={() => window.print()}
      className="inline-flex items-center gap-2 rounded-lg bg-black px-4 py-2.5 font-semibold text-white hover:bg-zinc-800"
    >
      <Printer size={18} /> Imprimir / Salvar PDF
    </button>
  );
}
