import { Hammer } from "lucide-react";

// Tela provisória de cada módulo até ele ser construído.
export function EmConstrucao({
  etapa,
  descricao,
  itens,
}: {
  etapa: number;
  descricao: string;
  itens: string[];
}) {
  return (
    <div className="rounded-2xl border border-borda bg-painel p-6">
      <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-marca/15 px-3 py-1 text-xs font-medium text-marca">
        <Hammer size={14} /> Em construção · etapa {etapa}
      </div>
      <p className="text-suave">{descricao}</p>
      <ul className="mt-4 space-y-2 text-sm">
        {itens.map((item) => (
          <li key={item} className="flex gap-2">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-marca" />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
