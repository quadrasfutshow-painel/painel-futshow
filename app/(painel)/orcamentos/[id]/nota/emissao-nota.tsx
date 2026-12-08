"use client";

import { useState, useTransition } from "react";
import { ExternalLink } from "lucide-react";
import { formatarDataHora, formatarDinheiro } from "@/lib/datas";
import type { Evento } from "@/lib/nfse";
import { cancelarNota, conferirNota, emitirNota, type RespostaNota } from "./actions";

export type NotaRegistrada = {
  id: string;
  serie: string;
  numeroRps: number;
  situacao: "enviando" | "emitida" | "recusada" | "cancelada";
  numeroNfe: number | null;
  codigoVerificacao: string | null;
  mensagens: Evento[];
  criadoEm: string;
  emitidaEm: string | null;
  canceladaEm: string | null;
};

const ROTULO: Record<NotaRegistrada["situacao"], string> = {
  enviando: "Sem confirmação",
  emitida: "Emitida",
  recusada: "Não emitida",
  cancelada: "Cancelada",
};

/** Endereço da nota no site da Prefeitura (para ver e imprimir). */
function enderecoNota(ccm: string, numero: number, codigo: string | null) {
  const p = new URLSearchParams({ ccm, nf: String(numero), cod: (codigo ?? "").replace(/\W/g, "") });
  return `https://nfe.prefeitura.sp.gov.br/contribuinte/notaprint.aspx?${p}`;
}

// Emissão de verdade da NFS-e (só administrador). A emissão e o cancelamento pedem confirmação.
export function EmissaoNota({
  id,
  ligada,
  liberado,
  notas,
  ccm,
  tomador,
  valor,
  notaAnotada,
}: {
  id: string;
  ligada: boolean;
  liberado: boolean;
  notas: NotaRegistrada[];
  ccm: string;
  tomador: string;
  valor: number;
  notaAnotada: string | null;
}) {
  const [ocupado, iniciar] = useTransition();
  const [confirmando, setConfirmando] = useState<"emitir" | "cancelar" | null>(null);
  const [r, setR] = useState<RespostaNota | null>(null);
  const ativa = notas.find((n) => n.situacao === "enviando" || n.situacao === "emitida");
  const anteriores = notas.filter((n) => n !== ativa);

  function rodar(acao: (id: string) => Promise<RespostaNota>) {
    setR(null);
    setConfirmando(null);
    iniciar(async () => {
      try {
        setR(await acao(id));
      } catch {
        setR({ ok: false, erro: "A operação demorou demais ou foi interrompida. Clique em “Conferir na Prefeitura” antes de tentar de novo." });
      }
    });
  }

  const botao = "rounded-lg px-5 py-2.5 font-semibold disabled:opacity-40";

  return (
    <div className="space-y-3">
      {ativa?.situacao === "emitida" && ativa.numeroNfe && (
        <div className="space-y-2 rounded-xl border border-green-500/40 bg-green-500/10 p-3 text-sm">
          <p className="text-base font-semibold text-green-400">Nota {ativa.numeroNfe} emitida</p>
          <p className="text-suave">
            {ativa.emitidaEm ? `Em ${formatarDataHora(ativa.emitidaEm)} · ` : ""}
            Código de verificação {ativa.codigoVerificacao ?? "—"} · RPS {ativa.serie} {ativa.numeroRps}
          </p>
          <a
            href={enderecoNota(ccm, ativa.numeroNfe, ativa.codigoVerificacao)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-marca hover:underline"
          >
            Ver a nota no site da Prefeitura <ExternalLink size={14} />
          </a>
          {ligada && confirmando !== "cancelar" && (
            <div>
              <button type="button" disabled={ocupado} onClick={() => setConfirmando("cancelar")} className="text-sm text-perigo hover:underline">
                Cancelar esta nota
              </button>
            </div>
          )}
        </div>
      )}

      {ativa?.situacao === "enviando" && (
        <div className="space-y-2 rounded-xl border border-yellow-500/40 bg-yellow-500/10 p-3 text-sm text-yellow-400">
          <p className="font-semibold">Envio sem confirmação (RPS {ativa.serie} {ativa.numeroRps})</p>
          <p>
            Não se sabe ainda se a Prefeitura gerou a nota. Confira antes de qualquer outra coisa: não emita pelo site nem tente de
            novo.
          </p>
        </div>
      )}

      {ativa && (
        <button type="button" disabled={ocupado} onClick={() => rodar(conferirNota)} className={`${botao} border border-borda hover:bg-fundo`}>
          {ocupado ? "Falando com a Prefeitura..." : "Conferir na Prefeitura"}
        </button>
      )}

      {!ativa && !ligada && (
        <p className="text-sm text-suave">
          A emissão automática está <strong>desligada</strong>. Por enquanto, emita pelo site da Prefeitura e anote o número no orçamento.
        </p>
      )}
      {!ativa && ligada && notaAnotada && (
        <p className="text-sm text-yellow-400">
          Este orçamento já tem a nota {notaAnotada} anotada. Para não emitir duas vezes, o painel não envia outra.
        </p>
      )}
      {!ativa && ligada && !notaAnotada && confirmando !== "emitir" && (
        <button
          type="button"
          disabled={!liberado || ocupado}
          onClick={() => {
            setR(null);
            setConfirmando("emitir");
          }}
          className={`${botao} bg-marca text-black hover:opacity-90`}
        >
          {ocupado ? "Emitindo na Prefeitura..." : "Emitir nota fiscal"}
        </button>
      )}

      {confirmando && (
        <div role="alertdialog" className="space-y-3 rounded-xl border border-perigo/50 bg-perigo/10 p-3 text-sm">
          {confirmando === "emitir" ? (
            <p>
              Emitir a nota de <strong>{formatarDinheiro(valor)}</strong> para <strong>{tomador}</strong>? Isso gera uma{" "}
              <strong>nota fiscal de verdade</strong> na Prefeitura.
            </p>
          ) : (
            <p>
              Cancelar a nota <strong>{ativa?.numeroNfe}</strong> na Prefeitura? O cancelamento <strong>não pode ser desfeito</strong>.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={ocupado}
              onClick={() => rodar(confirmando === "emitir" ? emitirNota : cancelarNota)}
              className={`${botao} bg-perigo text-white hover:opacity-90`}
            >
              {confirmando === "emitir" ? "Sim, emitir" : "Sim, cancelar a nota"}
            </button>
            <button type="button" onClick={() => setConfirmando(null)} className={`${botao} border border-borda hover:bg-fundo`}>
              Voltar
            </button>
          </div>
        </div>
      )}

      {r && (
        <div role="status" className="space-y-1 rounded-xl border border-borda p-3 text-sm">
          <p className={`font-semibold ${r.ok ? "text-green-400" : "text-perigo"}`}>{r.ok ? r.mensagem : r.erro}</p>
          {(r.ok ? r.avisos : (r.eventos ?? [])).map((e, n) => (
            <p key={n} className={r.ok ? "text-yellow-400" : "text-perigo"}>
              {e.codigo ? `${e.codigo}: ` : ""}
              {e.descricao}
            </p>
          ))}
        </div>
      )}

      {anteriores.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-suave">Envios anteriores ({anteriores.length})</summary>
          <ul className="mt-2 space-y-2">
            {anteriores.map((n) => (
              <li key={n.id} className="rounded-lg border border-borda p-2">
                <p>
                  <span className="font-medium">{ROTULO[n.situacao]}</span>
                  {n.numeroNfe ? ` · nota ${n.numeroNfe}` : ""} · RPS {n.serie} {n.numeroRps} · {formatarDataHora(n.criadoEm)}
                </p>
                {n.mensagens.map((e, i) => (
                  <p key={i} className="text-xs text-suave">
                    {e.codigo ? `${e.codigo}: ` : ""}
                    {e.descricao}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
