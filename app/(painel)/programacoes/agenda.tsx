"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Plus, X } from "lucide-react";
import { agoraParaInput, formatarDia } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { BLOCOS, type Bloco } from "@/lib/programacao";
import type { Categoria, Resultado } from "@/lib/tipos";
import { CampoPlaca } from "../campo-placa";
import {
  cancelarAgendamento,
  concluirServico,
  confirmarRetirada,
  criarAgendamento,
  editarAgendamento,
  naoRetirou,
  reagendar,
  trocarVeiculo,
} from "./actions";
import type { Programacao } from "./dados";

type Veiculo = {
  estadiaId: string;
  placa: string;
  modelo: string;
  categoria: Categoria;
  comRetirada: boolean;
  comServico: boolean;
};
type Acao = "retirado" | "editar" | "nao" | "reagendar" | "trocar" | "cancelar";
type Modal = { tipo: Acao; p: Programacao };

const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2 outline-none focus:border-marca";
const aberta = (p: Programacao) => p.situacao === "agendado" || p.situacao === "nao_retirado";

// Carros que podem entrar em cada bloco (do pátio, sem outra programação igual em aberto).
const livresPara = (bloco: Bloco, veiculos: Veiculo[]) =>
  veiculos.filter((v) => (bloco === "SERVICO" ? !v.comServico : v.categoria === bloco && !v.comRetirada));

const AVISO_PLACA: Record<Bloco, string> = {
  "0KM": "Não é um 0 KM do pátio, ou já tem retirada programada.",
  SEMINOVO: "Não é um seminovo do pátio, ou já tem retirada programada.",
  SERVICO: "Não está no pátio, ou já tem serviço programado.",
};

function etiqueta(p: Programacao): { nome: string; cor: string } | null {
  if (p.situacao === "nao_retirado") return { nome: "Não retirou", cor: "bg-yellow-500/15 text-yellow-400" };
  if (p.situacao === "cancelado") return { nome: "Cancelado", cor: "bg-perigo/15 text-perigo" };
  if (p.situacao === "feito") return { nome: "Feito", cor: "bg-green-500/15 text-green-400" };
  if (p.situacao === "retirado")
    return { nome: p.tipo === "servico" ? "Carro saiu" : "Retirado", cor: "bg-green-500/15 text-green-400" };
  return null;
}

export function Agenda({
  dia,
  hoje,
  programacoes,
  pendentes,
  veiculos,
  quemRetira,
  servicos,
}: {
  dia: string;
  hoje: string;
  programacoes: Programacao[];
  pendentes: Programacao[];
  veiculos: Veiculo[];
  quemRetira: string[];
  servicos: string[];
}) {
  const [modal, setModal] = useState<Modal | null>(null);
  const abrir = (tipo: Acao, p: Programacao) => setModal({ tipo, p });

  return (
    <>
      <datalist id="quem-retira">
        {quemRetira.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <datalist id="servicos">
        {servicos.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {dia === hoje && pendentes.length > 0 && (
        <section className="rounded-2xl border border-yellow-500/40 bg-painel">
          <h2 className="border-b border-borda px-4 py-2.5 font-semibold text-yellow-400">
            Pendentes de dias anteriores ({pendentes.length})
          </h2>
          <ul className="divide-y divide-borda">
            {pendentes.map((p) => (
              <Linha key={p.id} p={p} mostrarData abrir={abrir} />
            ))}
          </ul>
        </section>
      )}

      {BLOCOS.map((b) => {
        const lista = programacoes.filter((p) => p.bloco === b.chave);
        return (
          <section key={b.chave} className="rounded-2xl border border-borda bg-painel">
            <h2
              className="flex justify-between rounded-t-2xl px-4 py-2 font-bold text-black"
              style={{ backgroundColor: b.cor }}
            >
              {b.nome} <span>{lista.filter((p) => p.situacao !== "cancelado").length}</span>
            </h2>
            {lista.length > 0 ? (
              <ul className="divide-y divide-borda">
                {lista.map((p) => (
                  <Linha key={p.id} p={p} abrir={abrir} />
                ))}
              </ul>
            ) : (
              <p className="px-4 py-3 text-sm text-suave">Nenhum carro neste dia.</p>
            )}
            {dia >= hoje && <Adicionar bloco={b.chave} dia={dia} veiculos={livresPara(b.chave, veiculos)} />}
          </section>
        );
      })}

      {modal && <JanelaAcao modal={modal} hoje={hoje} veiculos={veiculos} fechar={() => setModal(null)} />}
    </>
  );
}

function Linha({
  p,
  mostrarData,
  abrir,
}: {
  p: Programacao;
  mostrarData?: boolean;
  abrir: (tipo: Acao, p: Programacao) => void;
}) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [mais, setMais] = useState(false);
  const [erro, setErro] = useState("");
  const s = etiqueta(p);
  const servico = p.tipo === "servico";
  const botao = "rounded-lg border border-borda px-3 py-1.5 text-sm hover:border-marca";

  function marcar(feito: boolean) {
    setErro("");
    iniciar(async () => {
      const r = await concluirServico(p.id, feito);
      if (!r.ok) return setErro(r.erro);
      router.refresh();
    });
  }

  return (
    <li className={`px-4 py-2.5 ${aberta(p) ? "" : "opacity-70"}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Link href={`/veiculos/${p.placa}`} className="w-24 font-bold tracking-wider hover:text-marca">
          {formatarPlaca(p.placa)}
        </Link>
        <span className="w-28 text-sm">{p.modelo || "—"}</span>
        <span className="w-20 font-semibold text-marca">{p.horario || "—"}</span>
        {mostrarData && <span className="text-sm text-yellow-400">{formatarDia(p.data)}</span>}
        <span className="min-w-32 flex-1 text-sm">
          {p.retira ?? "—"}
          {p.observacoes && <span className="text-suave"> · {p.observacoes}</span>}
        </span>
        {s && <span className={`rounded-full px-2.5 py-0.5 text-xs ${s.cor}`}>{s.nome}</span>}
        {aberta(p) && (
          <span className="flex gap-2">
            <button
              onClick={() => (servico ? marcar(true) : abrir("retirado", p))}
              disabled={enviando}
              className="rounded-lg border border-green-500/60 px-3 py-1.5 text-sm text-green-400 hover:bg-green-500/10 disabled:opacity-60"
            >
              {servico ? "Feito" : "Retirado"}
            </button>
            <button aria-label="Mais opções" aria-expanded={mais} onClick={() => setMais(!mais)} className={botao}>
              <MoreHorizontal size={16} />
            </button>
          </span>
        )}
        {p.situacao === "feito" && (
          <button onClick={() => marcar(false)} disabled={enviando} className="text-sm text-suave hover:text-texto">
            Desfazer
          </button>
        )}
      </div>
      {mais && aberta(p) && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button onClick={() => abrir("editar", p)} className={botao}>
            Editar
          </button>
          {!servico && p.situacao === "agendado" && (
            <button onClick={() => abrir("nao", p)} className={botao}>
              Não retirou
            </button>
          )}
          <button onClick={() => abrir("reagendar", p)} className={botao}>
            Mudar o dia
          </button>
          <button onClick={() => abrir("trocar", p)} className={botao}>
            Trocar carro
          </button>
          <button onClick={() => abrir("cancelar", p)} className={`${botao} text-perigo`}>
            Cancelar
          </button>
        </div>
      )}
      {p.historico && (
        <details className="mt-1 text-xs text-suave">
          <summary className="cursor-pointer">Histórico</summary>
          <p className="mt-1 whitespace-pre-line">{p.historico}</p>
        </details>
      )}
      {erro && (
        <p role="alert" className="mt-1 text-sm text-perigo">
          {erro}
        </p>
      )}
    </li>
  );
}

// Linha para lançar vários carros em seguida: depois de adicionar, o cursor volta para a placa.
function Adicionar({ bloco, dia, veiculos }: { bloco: Bloco; dia: string; veiculos: Veiculo[] }) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [vez, setVez] = useState(0);
  const [estadiaId, setEstadiaId] = useState("");
  const [modelo, setModelo] = useState("");
  const [horario, setHorario] = useState("");
  const [retira, setRetira] = useState("");
  const [erro, setErro] = useState("");
  const idPlaca = `placa-${bloco}`;
  const servico = bloco === "SERVICO";

  useEffect(() => {
    if (vez > 0) document.getElementById(idPlaca)?.focus();
  }, [vez, idPlaca]);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    iniciar(async () => {
      const r = await criarAgendamento({ estadiaId, data: dia, tipo: servico ? "servico" : "retirada", modelo, horario, retira });
      if (!r.ok) return setErro(r.erro);
      setEstadiaId("");
      setModelo("");
      setHorario("");
      setVez((n) => n + 1); // limpa a placa; quem retira/serviço fica para o próximo carro
      router.refresh();
    });
  }

  return (
    <form onSubmit={salvar} className="border-t border-borda p-3">
      <div className="grid grid-cols-2 items-start gap-2 sm:grid-cols-[10.5rem_8rem_7rem_1fr_auto]">
        <CampoPlaca
          key={vez}
          id={idPlaca}
          veiculos={veiculos}
          valor={estadiaId}
          aoEscolher={(id) => {
            setEstadiaId(id);
            setModelo(veiculos.find((v) => v.estadiaId === id)?.modelo ?? "");
          }}
          className={`${campo} font-bold tracking-wider`}
          aviso={AVISO_PLACA[bloco]}
        />
        <input
          aria-label="Modelo"
          placeholder="Modelo"
          value={modelo}
          onChange={(e) => setModelo(e.target.value)}
          maxLength={40}
          className={`${campo} uppercase`}
        />
        <input
          aria-label="Horário"
          placeholder="Horário"
          title="Uma hora (10:30) ou um texto (BOLSÃO)"
          value={horario}
          onChange={(e) => setHorario(e.target.value)}
          maxLength={20}
          className={`${campo} uppercase`}
        />
        <input
          aria-label={servico ? "Serviço" : "Quem retira"}
          placeholder={servico ? "Serviço (ex.: lavagem completa)" : "Quem retira"}
          list={servico ? "servicos" : "quem-retira"}
          value={retira}
          onChange={(e) => setRetira(e.target.value)}
          maxLength={80}
          className={`${campo} uppercase`}
        />
        <button
          disabled={enviando || !estadiaId}
          className="col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-marca px-4 py-2 font-semibold text-black hover:bg-marca-forte disabled:opacity-50 sm:col-span-1"
        >
          <Plus size={18} /> {enviando ? "..." : "Adicionar"}
        </button>
      </div>
      {erro && (
        <p role="alert" className="mt-2 text-sm text-perigo">
          {erro}
        </p>
      )}
    </form>
  );
}

const TITULOS: Record<Acao, string> = {
  retirado: "Confirmar retirada (registra a saída do pátio)",
  editar: "Editar",
  nao: "Não retirou",
  reagendar: "Mudar o dia",
  trocar: "Trocar o carro",
  cancelar: "Cancelar programação",
};

function JanelaAcao({
  modal: { tipo, p },
  hoje,
  veiculos,
  fechar,
}: {
  modal: Modal;
  hoje: string;
  veiculos: Veiculo[];
  fechar: () => void;
}) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [erro, setErro] = useState("");
  const [motivo, setMotivo] = useState("");
  const [saida, setSaida] = useState(agoraParaInput());
  const [como, setComo] = useState("RETIRADA AGENDADA");
  const [condutor, setCondutor] = useState(p.retira ?? "");
  const [novaData, setNovaData] = useState(p.data < hoje ? hoje : p.data);
  const [horario, setHorario] = useState(p.horario);
  const [modelo, setModelo] = useState(p.modelo);
  const [retira, setRetira] = useState(p.retira ?? "");
  const [novoVeiculo, setNovoVeiculo] = useState("");
  const pedeMotivo = tipo !== "retirado" && tipo !== "editar";

  function confirmar() {
    setErro("");
    iniciar(async () => {
      let r: Resultado;
      if (tipo === "retirado") r = await confirmarRetirada(p.id, { saida, como, condutor });
      else if (tipo === "editar") r = await editarAgendamento(p.id, { modelo, horario, retira });
      else if (tipo === "nao") r = await naoRetirou(p.id, motivo);
      else if (tipo === "reagendar") r = await reagendar(p.id, novaData, horario, motivo);
      else if (tipo === "trocar") r = await trocarVeiculo(p.id, novoVeiculo, motivo);
      else r = await cancelarAgendamento(p.id, motivo);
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
      <div className="max-h-[92vh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-2xl border border-borda bg-painel p-5 sm:rounded-2xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="font-semibold">{TITULOS[tipo]}</p>
            <p className="text-sm text-suave">
              {[formatarPlaca(p.placa), p.modelo, formatarDia(p.data), p.horario, p.retira].filter(Boolean).join(" · ")}
            </p>
          </div>
          <button aria-label="Fechar" onClick={fechar} className="text-suave hover:text-texto">
            <X size={20} />
          </button>
        </div>

        {tipo === "retirado" && (
          <>
            <Campo rotulo="Data e hora da saída *">
              <input type="datetime-local" value={saida} onChange={(e) => setSaida(e.target.value)} className={campo} />
            </Campo>
            <Campo rotulo="Como o carro saiu *">
              <input value={como} onChange={(e) => setComo(e.target.value)} className={`${campo} uppercase`} />
            </Campo>
            <Campo rotulo="Condutor / quem retirou">
              <input value={condutor} onChange={(e) => setCondutor(e.target.value)} className={`${campo} uppercase`} />
            </Campo>
          </>
        )}

        {tipo === "editar" && (
          <Campo rotulo="Modelo">
            <input value={modelo} onChange={(e) => setModelo(e.target.value)} maxLength={40} className={`${campo} uppercase`} />
          </Campo>
        )}
        {tipo === "reagendar" && (
          <Campo rotulo="Nova data *">
            <input type="date" min={hoje} value={novaData} onChange={(e) => setNovaData(e.target.value)} className={campo} />
          </Campo>
        )}
        {(tipo === "editar" || tipo === "reagendar") && (
          <Campo rotulo="Horário (ou texto, como BOLSÃO)">
            <input value={horario} onChange={(e) => setHorario(e.target.value)} maxLength={20} className={`${campo} uppercase`} />
          </Campo>
        )}
        {tipo === "editar" && (
          <Campo rotulo={p.tipo === "servico" ? "Serviço" : "Quem retira"}>
            <input value={retira} onChange={(e) => setRetira(e.target.value)} maxLength={80} className={`${campo} uppercase`} />
          </Campo>
        )}

        {tipo === "trocar" && (
          <Campo rotulo="Novo veículo (no pátio) *">
            <CampoPlaca
              veiculos={livresPara(p.bloco, veiculos).filter((v) => v.estadiaId !== p.estadiaId)}
              valor={novoVeiculo}
              aoEscolher={setNovoVeiculo}
              className={`${campo} font-bold tracking-wider`}
              aviso={AVISO_PLACA[p.bloco]}
            />
          </Campo>
        )}

        {pedeMotivo && (
          <Campo rotulo={tipo === "nao" ? "Motivo (opcional)" : "Motivo *"}>
            <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className={campo} />
          </Campo>
        )}

        {erro && (
          <p role="alert" className="text-sm text-perigo">
            {erro}
          </p>
        )}
        <button
          onClick={confirmar}
          disabled={enviando}
          className={`w-full rounded-lg py-3 font-semibold disabled:opacity-60 ${
            tipo === "cancelar" ? "border border-perigo text-perigo hover:bg-perigo/10" : "bg-marca text-black hover:bg-marca-forte"
          }`}
        >
          {enviando ? "Salvando..." : "Confirmar"}
        </button>
      </div>
    </div>
  );
}

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-suave">{rotulo}</span>
      {children}
    </label>
  );
}
