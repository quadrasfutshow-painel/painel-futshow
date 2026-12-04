"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, LogOut, X } from "lucide-react";
import { agoraParaInput, formatarDia } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { BLOCOS } from "@/lib/programacao";
import { CampoPlaca, type OpcaoPlaca } from "../campo-placa";
import { naoRetirou } from "../programacoes/actions";
import type { Programacao } from "../programacoes/dados";
import { registrarSaida } from "../veiculos/actions";

type Carro = { estadiaId: string; placa: string; modelo: string; retira: string; como: string };
type Janela = { tipo: "saida"; carro: Carro } | { tipo: "nao"; p: Programacao };

const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2.5 outline-none focus:border-marca";

export function Saidas({
  hoje,
  retiradas,
  avisos,
  veiculos,
}: {
  hoje: string;
  retiradas: Programacao[];
  avisos: Record<string, string>; // estadiaId → o que falta no carro
  veiculos: OpcaoPlaca[];
}) {
  const [janela, setJanela] = useState<Janela | null>(null);
  const [avulso, setAvulso] = useState("");
  const [vez, setVez] = useState(0);

  const liberarAvulso = () => {
    const v = veiculos.find((x) => x.estadiaId === avulso);
    if (!v) return;
    const p = retiradas.find((x) => x.estadiaId === avulso);
    setJanela({
      tipo: "saida",
      carro: { ...v, modelo: p?.modelo ?? "", retira: p?.retira ?? "", como: p ? "RETIRADA AGENDADA" : "" },
    });
  };

  return (
    <>
      {BLOCOS.filter((b) => b.chave !== "SERVICO").map((b) => {
        const lista = retiradas.filter((p) => p.bloco === b.chave);
        return (
          <section key={b.chave} className="overflow-hidden rounded-2xl border border-borda bg-painel">
            <h2 className="flex justify-between px-4 py-2 font-bold text-black" style={{ backgroundColor: b.cor }}>
              {b.nome} <span>{lista.length}</span>
            </h2>
            {lista.length === 0 ? (
              <p className="px-4 py-3 text-sm text-suave">Nenhum carro para sair.</p>
            ) : (
              <ul className="divide-y divide-borda">
                {lista.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                    <span className="w-24 text-lg font-bold tracking-wider">{formatarPlaca(p.placa)}</span>
                    <span className="w-28 text-sm">{p.modelo || "—"}</span>
                    <span className="w-20 font-semibold text-marca">{p.horario || "—"}</span>
                    <span className="min-w-32 flex-1 text-sm">
                      {p.retira ?? "—"}
                      {p.data < hoje && <span className="text-yellow-400"> · era para {formatarDia(p.data)}</span>}
                      {p.situacao === "nao_retirado" && <span className="text-yellow-400"> · não retirou</span>}
                      {avisos[p.estadiaId] && (
                        <span className="flex items-center gap-1 text-marca">
                          <AlertTriangle size={14} /> {avisos[p.estadiaId]}
                        </span>
                      )}
                    </span>
                    <span className="flex gap-2">
                      <button
                        onClick={() =>
                          setJanela({
                            tipo: "saida",
                            carro: { ...p, retira: p.retira ?? "", como: "RETIRADA AGENDADA" },
                          })
                        }
                        className="inline-flex items-center gap-2 rounded-lg bg-marca px-4 py-2 font-semibold text-black hover:bg-marca-forte"
                      >
                        <LogOut size={16} /> Registrar saída
                      </button>
                      {p.situacao === "agendado" && (
                        <button
                          onClick={() => setJanela({ tipo: "nao", p })}
                          className="rounded-lg border border-borda px-3 py-2 text-sm hover:border-marca"
                        >
                          Não retirou
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      <section className="rounded-2xl border border-borda bg-painel p-4">
        <h2 className="mb-2 font-semibold">Saída de carro sem programação</h2>
        <div className="flex flex-wrap items-start gap-2">
          <div className="w-56">
            <CampoPlaca
              key={vez}
              id="placa-avulsa"
              veiculos={veiculos}
              valor={avulso}
              aoEscolher={setAvulso}
              className={`${campo} font-bold tracking-wider`}
              aviso="Essa placa não está no pátio."
            />
          </div>
          <button
            onClick={liberarAvulso}
            disabled={!avulso}
            className="rounded-lg border border-borda px-4 py-2.5 hover:border-marca disabled:opacity-50"
          >
            Registrar saída
          </button>
        </div>
      </section>

      {janela && (
        <Confirmar
          janela={janela}
          aviso={janela.tipo === "saida" ? avisos[janela.carro.estadiaId] : undefined}
          fechar={() => setJanela(null)}
          concluido={() => {
            setJanela(null);
            setAvulso("");
            setVez((n) => n + 1);
          }}
        />
      )}
    </>
  );
}

function Confirmar({
  janela,
  aviso,
  fechar,
  concluido,
}: {
  janela: Janela;
  aviso?: string;
  fechar: () => void;
  concluido: () => void;
}) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const carro = janela.tipo === "saida" ? janela.carro : null;
  const [saida, setSaida] = useState(agoraParaInput());
  const [como, setComo] = useState(carro?.como ?? "");
  const [condutor, setCondutor] = useState(carro?.retira ?? "");
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const alvo = janela.tipo === "saida" ? janela.carro : janela.p;

  function confirmar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    iniciar(async () => {
      const r =
        janela.tipo === "saida"
          ? await registrarSaida(janela.carro.estadiaId, janela.carro.placa, {
              saida,
              como: como.toUpperCase(),
              condutor: condutor.toUpperCase(),
            })
          : await naoRetirou(janela.p.id, motivo);
      if (!r.ok) return setErro(r.erro);
      concluido();
      router.refresh();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
      onClick={(e) => e.target === e.currentTarget && fechar()}
    >
      <form
        onSubmit={confirmar}
        className="max-h-[92vh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-2xl border border-borda bg-painel p-5 sm:rounded-2xl"
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-suave">{janela.tipo === "saida" ? "Registrar saída" : "Não retirou"}</p>
            <p className="text-2xl font-bold tracking-wider">{formatarPlaca(alvo.placa)}</p>
            <p className="text-sm text-suave">{[alvo.modelo, alvo.retira].filter(Boolean).join(" · ")}</p>
          </div>
          <button type="button" aria-label="Fechar" onClick={fechar} className="text-suave hover:text-texto">
            <X size={20} />
          </button>
        </div>

        {aviso && (
          <p className="flex gap-2 rounded-lg border border-marca/40 bg-marca/10 p-2 text-sm text-marca">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {aviso}. Confira antes de liberar.
          </p>
        )}

        {janela.tipo === "saida" ? (
          <>
            <label className="block">
              <span className="mb-1 block text-sm text-suave">Data e hora da saída *</span>
              <input type="datetime-local" value={saida} onChange={(e) => setSaida(e.target.value)} className={campo} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm text-suave">Quem retirou</span>
              <input value={condutor} onChange={(e) => setCondutor(e.target.value)} className={`${campo} uppercase`} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm text-suave">Como o carro saiu *</span>
              <input
                value={como}
                onChange={(e) => setComo(e.target.value)}
                placeholder="Ex.: rodando, guincho"
                className={`${campo} uppercase`}
              />
            </label>
          </>
        ) : (
          <label className="block">
            <span className="mb-1 block text-sm text-suave">Motivo (opcional)</span>
            <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className={campo} />
          </label>
        )}

        {erro && (
          <p role="alert" className="text-sm text-perigo">
            {erro}
          </p>
        )}
        <button
          disabled={enviando}
          className="w-full rounded-lg bg-marca py-3 font-semibold text-black hover:bg-marca-forte disabled:opacity-60"
        >
          {enviando ? "Salvando..." : "Confirmar"}
        </button>
      </form>
    </div>
  );
}
