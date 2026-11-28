"use client";

import { useState } from "react";

// Miniaturas das fotos de avaria; toque para ampliar.
export function Fotos({ urls }: { urls: string[] }) {
  const [grande, setGrande] = useState<string | null>(null);
  return (
    <>
      <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
        {urls.map((url, i) => (
          <button key={url} onClick={() => setGrande(url)} className="overflow-hidden rounded-lg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`Foto da avaria ${i + 1}`} className="aspect-square w-full object-cover" />
          </button>
        ))}
      </div>
      {grande && (
        <button
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          onClick={() => setGrande(null)}
          aria-label="Fechar foto"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={grande} alt="Foto da avaria ampliada" className="max-h-full max-w-full rounded-lg" />
        </button>
      )}
    </>
  );
}
