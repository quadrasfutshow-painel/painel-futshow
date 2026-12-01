"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { CampoConfig, Config } from "@/lib/config";
import { salvarConfig } from "./actions";

type Item = { campo: CampoConfig; titulo: string; ajuda: string; unidade: "dias" | "diárias" | "R$" | "%"; cobranca: boolean };

const GRUPOS: { titulo: string; itens: Item[] }[] = [
  {
    titulo: "0 KM",
    itens: [
      { campo: "km0Diaria", titulo: "Diária sugerida", ajuda: "Valor que já vem preenchido ao aprovar a entrada de um 0 KM. Não muda carros já aprovados.", unidade: "R$", cobranca: false },
      { campo: "km0Carencia", titulo: "Carência", ajuda: "Primeiras diárias de cada passagem, grátis (atravessa a virada do mês: entrou 31 → 31, 01 e 02).", unidade: "diárias", cobranca: true },
      { campo: "km0Checklist", titulo: "Checklist / preparação", ajuda: "Vistoria na entrega do veículo. Cobrado de todo carro que sai.", unidade: "R$", cobranca: true },
      { campo: "km0Lavagem", titulo: "Lavagem", ajuda: "Preparação antes de sair. Cobrado de todo carro que sai.", unidade: "R$", cobranca: true },
      { campo: "km0Combustivel", titulo: "Abastecimento · combustível", ajuda: "Parte do combustível (coluna \"valor combustível\" da medição).", unidade: "R$", cobranca: true },
      { campo: "km0Abastecimento", titulo: "Abastecimento · serviço", ajuda: "Parte do serviço (coluna \"Abastecimento\" da medição).", unidade: "R$", cobranca: true },
      { campo: "km0Movimentacao", titulo: "Movimentação e outros serviços", ajuda: "Cobrado de todo carro que sai.", unidade: "R$", cobranca: true },
    ],
  },
  {
    titulo: "Seminovos",
    itens: [
      { campo: "semiDiaria", titulo: "Diária sugerida", ajuda: "Valor que já vem preenchido ao aprovar a entrada de um Seminovo. Não muda carros já aprovados.", unidade: "R$", cobranca: false },
      { campo: "carencia", titulo: "Carência", ajuda: "Primeiras diárias de cada passagem, grátis (atravessa a virada do mês; cada volta ganha nova carência).", unidade: "diárias", cobranca: true },
      { campo: "semiChecklistEntrada", titulo: "Checklist de entrada", ajuda: "Cobrado no mês em que o carro entra.", unidade: "R$", cobranca: true },
      { campo: "semiRecebimento", titulo: "Recebimento devolução", ajuda: "Cobrado uma vez, no mês em que o carro chega ao pátio.", unidade: "R$", cobranca: true },
      { campo: "semiChecklistSaida", titulo: "Checklist de saída", ajuda: "Cobrado no mês em que o carro sai.", unidade: "R$", cobranca: true },
      { campo: "semiMovimentacao", titulo: "Movimentação (manobra na saída)", ajuda: "Taxa de manobra no dia da saída.", unidade: "R$", cobranca: true },
    ],
  },
  {
    titulo: "Geral",
    itens: [
      { campo: "alertaDias", titulo: "Aviso de carro parado", ajuda: "Mostra \"há mais de X dias\" no Dashboard e na Posição do pátio.", unidade: "dias", cobranca: false },
      { campo: "oficinaAliquota", titulo: "Imposto da nota fiscal (oficina)", ajuda: "Alíquota descontada do valor do orçamento no relatório da oficina (valor líquido).", unidade: "%", cobranca: true },
    ],
  },
];
const ITENS = GRUPOS.flatMap((g) => g.itens);

const paraTexto = (item: Item, v: number) => (item.unidade === "R$" || item.unidade === "%" ? v.toFixed(2).replace(".", ",") : String(v));
const paraNumero = (t: string) => Number(t.trim().replace(/\./g, "").replace(",", "."));

export function FormRegras({ atual }: { atual: Config }) {
  const router = useRouter();
  const [salvando, iniciar] = useTransition();
  const inicial = () => Object.fromEntries(ITENS.map((i) => [i.campo, paraTexto(i, atual[i.campo])])) as Record<CampoConfig, string>;
  const [textos, setTextos] = useState(inicial);
  const [confirmar, setConfirmar] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  const novo = Object.fromEntries(ITENS.map((i) => [i.campo, paraNumero(textos[i.campo])])) as Config;
  const mudados = ITENS.filter((i) => novo[i.campo] !== atual[i.campo]);
  const mudouCobranca = mudados.filter((i) => i.cobranca);

  function salvar() {
    if (mudouCobranca.length > 0 && !confirmar) return setConfirmar(true);
    setMsg(null);
    iniciar(async () => {
      const r = await salvarConfig(novo);
      setConfirmar(false);
      if (!r.ok) return setMsg({ ok: false, texto: r.erro });
      setMsg({ ok: true, texto: "Configurações salvas." });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {GRUPOS.map((g) => (
        <fieldset key={g.titulo} className="space-y-3">
          <legend className="mb-2 text-sm font-semibold text-marca">{g.titulo}</legend>
          {g.itens.map((i) => (
            <label key={i.campo} className="flex flex-wrap items-center justify-between gap-3">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{i.titulo}</span>
                <span className="text-sm text-suave">{i.ajuda}</span>
              </span>
              <span className="flex items-center gap-2">
                {i.unidade === "R$" && <span className="text-sm text-suave">R$</span>}
                <input
                  inputMode={i.unidade === "R$" || i.unidade === "%" ? "decimal" : "numeric"}
                  value={textos[i.campo]}
                  onChange={(e) => {
                    setTextos({ ...textos, [i.campo]: e.target.value.replace(/[^0-9,.]/g, "") });
                    setConfirmar(false);
                  }}
                  className="w-24 rounded-xl border border-borda bg-painel-2 px-3 py-2 text-right"
                />
                {i.unidade !== "R$" && <span className="w-12 text-sm text-suave">{i.unidade}</span>}
              </span>
            </label>
          ))}
        </fieldset>
      ))}

      {confirmar && (
        <div className="rounded-xl border border-yellow-500/40 bg-yellow-500/10 p-3 text-sm text-yellow-400">
          Você está mudando regras de cobrança ({mudouCobranca.map((i) => i.titulo.toLowerCase()).join(", ")}). Isso recalcula a
          prévia do mês e os meses ainda sem fechamento gerado. Fechamentos já gerados não mudam. Clique em{" "}
          <b>Confirmar e salvar</b> para continuar.
        </div>
      )}

      {msg && <p className={`text-sm ${msg.ok ? "text-green-400" : "text-perigo"}`}>{msg.texto}</p>}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={salvar}
          disabled={mudados.length === 0 || salvando}
          className="rounded-xl bg-marca px-4 py-2 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
        >
          {salvando ? "Salvando..." : confirmar ? "Confirmar e salvar" : "Salvar"}
        </button>
        {mudados.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setTextos(inicial());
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
