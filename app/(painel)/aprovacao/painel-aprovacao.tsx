"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, X } from "lucide-react";
import { formatarDataHora, formatarDinheiro } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { NOME_CATEGORIA, type Categoria, type Tarifa } from "@/lib/tipos";
import { aprovarEntrada, cancelarEntrada } from "./actions";

export type Pendente = {
  id: string;
  placa: string;
  categoria: Categoria;
  entradaEm: string;
  avaria: boolean;
  avariaDescricao: string | null;
  observacoes: string | null;
  fotos: string[];
};

export function PainelAprovacao({
  pendentes,
  tarifas,
  sugeridas,
}: {
  pendentes: Pendente[];
  tarifas: Tarifa[];
  sugeridas: Record<Categoria, number>; // diária sugerida por categoria (Configurações)
}) {
  const [aberto, setAberto] = useState<Pendente | null>(null);
  const colunas: Categoria[] = ["0KM", "SEMINOVO"];

  return (
    <>
      <p className="mb-4 text-sm text-suave">
        {pendentes.length === 0
          ? "Nenhuma entrada aguardando aprovação."
          : `${pendentes.length} entrada(s) aguardando aprovação. Toque em uma para conferir.`}
      </p>

      {/* Sempre duas colunas: 0 KM | Seminovos */}
      <div className="grid grid-cols-2 gap-3 lg:gap-6">
        {colunas.map((cat) => {
          const itens = pendentes.filter((p) => p.categoria === cat);
          return (
            <section key={cat} className="min-w-0 rounded-2xl border border-borda bg-painel p-2 sm:p-4">
              <h2 className="mb-3 flex items-center justify-between px-1 font-semibold">
                {cat === "0KM" ? "0 KM" : "Seminovos"}
                <span className="rounded-full bg-painel-2 px-2 py-0.5 text-xs text-suave">{itens.length}</span>
              </h2>
              {itens.length === 0 ? (
                <p className="px-1 py-6 text-center text-xs text-suave">Nada pendente.</p>
              ) : (
                <ul className="space-y-2">
                  {itens.map((p) => (
                    <li key={p.id}>
                      <button
                        onClick={() => setAberto(p)}
                        className="w-full rounded-xl border border-borda bg-fundo p-2 text-left transition hover:border-marca sm:p-3"
                      >
                        <span className="block truncate font-bold tracking-wider sm:text-lg">
                          {formatarPlaca(p.placa)}
                        </span>
                        <span className="block text-xs text-suave">{formatarDataHora(p.entradaEm)}</span>
                        {p.avaria && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded bg-marca/15 px-1.5 py-0.5 text-xs text-marca">
                            <AlertTriangle size={12} /> Avaria{p.fotos.length ? ` · ${p.fotos.length} foto(s)` : ""}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {aberto && <Detalhe key={aberto.id} pendente={aberto} tarifas={tarifas} sugerida={sugeridas[aberto.categoria]} fechar={() => setAberto(null)} />}
    </>
  );
}

function Detalhe({
  pendente: p,
  tarifas,
  sugerida,
  fechar,
}: {
  pendente: Pendente;
  tarifas: Tarifa[];
  sugerida: number;
  fechar: () => void;
}) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [valor, setValor] = useState(
    sugerida > 0 ? sugerida.toFixed(2).replace(".", ",") : "",
  );
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [fotoGrande, setFotoGrande] = useState<string | null>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [fechar]);

  function aprovar() {
    setErro("");
    const numero = Number(valor.replace(/\./g, "").replace(",", "."));
    if (!valor || !Number.isFinite(numero) || numero <= 0) return setErro("Informe o valor da diária.");
    iniciar(async () => {
      const r = await aprovarEntrada(p.id, numero);
      if (!r.ok) return setErro(r.erro);
      fechar();
      router.refresh();
    });
  }

  function cancelar() {
    setErro("");
    iniciar(async () => {
      const r = await cancelarEntrada(p.id, motivo);
      if (!r.ok) return setErro(r.erro);
      fechar();
      router.refresh();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
      onClick={(e) => e.target === e.currentTarget && fechar()}
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-borda bg-painel p-5 sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <p className="text-2xl font-bold tracking-widest">{formatarPlaca(p.placa)}</p>
            <p className="text-sm text-suave">
              {NOME_CATEGORIA[p.categoria]} · entrada {formatarDataHora(p.entradaEm)}
            </p>
          </div>
          <button aria-label="Fechar" onClick={fechar} className="rounded-md p-1 text-suave hover:text-texto">
            <X size={22} />
          </button>
        </div>

        <div className="space-y-3 text-sm">
          <div className="rounded-xl border border-borda bg-fundo p-3">
            <p className="mb-1 text-suave">Avaria</p>
            {p.avaria ? (
              <p className="flex items-start gap-2 text-marca">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {p.avariaDescricao}
              </p>
            ) : (
              <p>Sem avaria informada.</p>
            )}
            {p.fotos.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {p.fotos.map((url, i) => (
                  <button key={url} onClick={() => setFotoGrande(url)} className="overflow-hidden rounded-lg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`Foto da avaria ${i + 1}`} className="aspect-square w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {p.observacoes && (
            <div className="rounded-xl border border-borda bg-fundo p-3">
              <p className="mb-1 text-suave">Observações</p>
              <p className="whitespace-pre-line">{p.observacoes}</p>
            </div>
          )}
        </div>

        {!cancelando ? (
          <div className="mt-5 space-y-3">
            <label htmlFor="valor" className="block text-sm text-suave">
              Valor da diária *
            </label>
            {tarifas.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {tarifas.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setValor(t.valor.toFixed(2).replace(".", ","))}
                    className="rounded-lg border border-borda px-3 py-1.5 text-sm hover:border-marca"
                  >
                    {t.nome} · {formatarDinheiro(t.valor)}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center rounded-lg border border-borda bg-fundo focus-within:border-marca">
              <span className="pl-3 text-suave">R$</span>
              <input
                id="valor"
                inputMode="decimal"
                value={valor}
                onChange={(e) => setValor(e.target.value.replace(/[^0-9,.]/g, ""))}
                placeholder="0,00"
                className="w-full bg-transparent px-2 py-3 text-lg outline-none"
              />
            </div>

            {erro && <p role="alert" className="text-sm text-perigo">{erro}</p>}

            <button
              onClick={aprovar}
              disabled={enviando}
              className="w-full rounded-lg bg-marca py-3 font-semibold text-black hover:bg-marca-forte disabled:opacity-60"
            >
              {enviando ? "Aprovando..." : "Aprovar entrada"}
            </button>
            <button
              onClick={() => {
                setErro("");
                setCancelando(true);
              }}
              className="w-full py-2 text-sm text-suave hover:text-perigo"
            >
              Entrada registrada por engano? Cancelar
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            <label htmlFor="motivo" className="block text-sm text-suave">
              Motivo do cancelamento *
            </label>
            <textarea
              id="motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={2}
              placeholder="Ex.: placa digitada errada"
              className="w-full rounded-lg border border-borda bg-fundo px-3 py-2 outline-none focus:border-marca"
            />
            {erro && <p role="alert" className="text-sm text-perigo">{erro}</p>}
            <button
              onClick={cancelar}
              disabled={enviando}
              className="w-full rounded-lg border border-perigo py-3 font-semibold text-perigo hover:bg-perigo/10 disabled:opacity-60"
            >
              {enviando ? "Cancelando..." : "Confirmar cancelamento"}
            </button>
            <button onClick={() => setCancelando(false)} className="w-full py-2 text-sm text-suave">
              Voltar
            </button>
          </div>
        )}
      </div>

      {fotoGrande && (
        <button
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          onClick={() => setFotoGrande(null)}
          aria-label="Fechar foto"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fotoGrande} alt="Foto da avaria ampliada" className="max-h-full max-w-full rounded-lg" />
        </button>
      )}
    </div>
  );
}
