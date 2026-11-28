"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarPlus, Droplets, X } from "lucide-react";
import { agoraParaInput, formatarDia } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { NOME_CATEGORIA, type Categoria, type Resultado } from "@/lib/tipos";
import {
  cancelarAgendamento,
  confirmarRetirada,
  criarAgendamento,
  marcarPreparo,
  naoRetirou,
  reagendar,
  trocarVeiculo,
} from "./actions";

export type Agendamento = {
  id: string;
  estadiaId: string;
  data: string;
  hora: string | null;
  retira: string | null;
  preparo: boolean;
  preparoFeito: boolean;
  observacoes: string | null;
  historico: string | null;
  situacao: "agendado" | "nao_retirado" | "retirado" | "cancelado";
  placa: string;
  categoria: Categoria;
};

type Veiculo = { estadiaId: string; placa: string; agendado: boolean };
type Modal = null | { tipo: "retirado" | "nao" | "reagendar" | "trocar" | "cancelar"; ag: Agendamento };

const SITUACAO: Record<Agendamento["situacao"], { nome: string; cor: string }> = {
  agendado: { nome: "Agendado", cor: "bg-sky-500/15 text-sky-400" },
  nao_retirado: { nome: "Não retirou", cor: "bg-yellow-500/15 text-yellow-400" },
  retirado: { nome: "Retirado", cor: "bg-green-500/15 text-green-400" },
  cancelado: { nome: "Cancelado", cor: "bg-perigo/15 text-perigo" },
};

const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2.5 outline-none focus:border-marca";

export function Agenda({
  dia,
  hoje,
  agendamentos,
  pendentes,
  preparo,
  veiculos,
  sugestoes,
}: {
  dia: string;
  hoje: string;
  agendamentos: Agendamento[];
  pendentes: Agendamento[];
  preparo: Agendamento[];
  veiculos: Veiculo[];
  sugestoes: string[];
}) {
  const [novo, setNovo] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const abertos = agendamentos.filter((a) => a.situacao === "agendado" || a.situacao === "nao_retirado");
  const fechados = agendamentos.filter((a) => !abertos.includes(a));

  return (
    <>
      <datalist id="quem-retira">
        {sugestoes.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {!novo ? (
        <button
          onClick={() => setNovo(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-marca px-4 py-2.5 font-semibold text-black hover:bg-marca-forte"
        >
          <CalendarPlus size={18} /> Novo agendamento
        </button>
      ) : (
        <NovoAgendamento dia={dia < hoje ? hoje : dia} hoje={hoje} veiculos={veiculos} fechar={() => setNovo(false)} />
      )}

      {dia === hoje && pendentes.length > 0 && (
        <Secao titulo="Pendentes de dias anteriores" quantidade={pendentes.length} destaque>
          {pendentes.map((a) => (
            <Cartao key={a.id} ag={a} mostrarData abrir={(tipo) => setModal({ tipo, ag: a })} />
          ))}
        </Secao>
      )}

      {dia === hoje && preparo.length > 0 && (
        <Secao titulo="Preparo / lavagem · hoje e amanhã" quantidade={preparo.length}>
          {preparo.map((a) => (
            <ItemPreparo key={a.id} ag={a} hoje={hoje} />
          ))}
        </Secao>
      )}

      <Secao titulo={`Retiradas de ${formatarDia(dia)}`} quantidade={abertos.length}>
        {abertos.length === 0 && <p className="text-sm text-suave">Nenhuma retirada em aberto neste dia.</p>}
        {abertos.map((a) => (
          <Cartao key={a.id} ag={a} abrir={(tipo) => setModal({ tipo, ag: a })} />
        ))}
      </Secao>

      {fechados.length > 0 && (
        <Secao titulo="Concluídos / cancelados neste dia" quantidade={fechados.length}>
          {fechados.map((a) => (
            <Cartao key={a.id} ag={a} />
          ))}
        </Secao>
      )}

      {modal && <JanelaAcao modal={modal} hoje={hoje} veiculos={veiculos} fechar={() => setModal(null)} />}
    </>
  );
}

function Secao({
  titulo,
  quantidade,
  destaque,
  children,
}: {
  titulo: string;
  quantidade: number;
  destaque?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className={`mb-3 text-lg font-semibold ${destaque ? "text-yellow-400" : ""}`}>
        {titulo} <span className="text-suave">({quantidade})</span>
      </h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function Cartao({
  ag,
  mostrarData,
  abrir,
}: {
  ag: Agendamento;
  mostrarData?: boolean;
  abrir?: (tipo: NonNullable<Modal>["tipo"]) => void;
}) {
  const s = SITUACAO[ag.situacao];
  const aberto = ag.situacao === "agendado" || ag.situacao === "nao_retirado";
  const botao = "rounded-lg border border-borda px-3 py-1.5 text-sm hover:border-marca";
  return (
    <div className={`rounded-2xl border border-borda bg-painel p-4 ${aberto ? "" : "opacity-70"}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="w-14 text-lg font-semibold text-marca">{ag.hora ?? "--:--"}</span>
        <Link href={`/veiculos/${ag.placa}`} className="text-lg font-bold tracking-wider hover:text-marca">
          {formatarPlaca(ag.placa)}
        </Link>
        <span className="rounded bg-painel-2 px-2 py-0.5 text-xs">{NOME_CATEGORIA[ag.categoria]}</span>
        {mostrarData && <span className="text-sm text-yellow-400">{formatarDia(ag.data)}</span>}
        {ag.preparo && (
          <span
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs ${
              ag.preparoFeito ? "bg-green-500/15 text-green-400" : "bg-marca/15 text-marca"
            }`}
          >
            <Droplets size={12} /> {ag.preparoFeito ? "Preparo feito" : "Precisa de preparo"}
          </span>
        )}
        <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs ${s.cor}`}>{s.nome}</span>
      </div>
      <p className="mt-1 text-sm">
        <span className="text-suave">Retira:</span> {ag.retira ?? "—"}
        {ag.observacoes && <span className="text-suave"> · {ag.observacoes}</span>}
      </p>
      {ag.historico && (
        <details className="mt-1 text-xs text-suave">
          <summary className="cursor-pointer">Histórico</summary>
          <p className="mt-1 whitespace-pre-line">{ag.historico}</p>
        </details>
      )}
      {aberto && abrir && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() => abrir("retirado")}
            className="rounded-lg bg-marca px-3 py-1.5 text-sm font-semibold text-black hover:bg-marca-forte"
          >
            Retirado
          </button>
          {ag.situacao === "agendado" && (
            <button onClick={() => abrir("nao")} className={botao}>
              Não retirou
            </button>
          )}
          <button onClick={() => abrir("reagendar")} className={botao}>
            Reagendar
          </button>
          <button onClick={() => abrir("trocar")} className={botao}>
            Trocar carro
          </button>
          <button onClick={() => abrir("cancelar")} className={`${botao} text-suave hover:text-perigo`}>
            Cancelar
          </button>
        </div>
      )}
    </div>
  );
}

function ItemPreparo({ ag, hoje }: { ag: Agendamento; hoje: string }) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-borda bg-painel px-4 py-2.5">
      <span className="font-bold tracking-wider">{formatarPlaca(ag.placa)}</span>
      <span className="text-sm text-suave">
        {ag.data === hoje ? "hoje" : "amanhã"} {ag.hora ?? ""} · {ag.retira ?? ""}
      </span>
      <button
        disabled={enviando}
        onClick={() =>
          iniciar(async () => {
            await marcarPreparo(ag.id, true);
            router.refresh();
          })
        }
        className="ml-auto rounded-lg border border-green-500/60 px-3 py-1.5 text-sm text-green-400 hover:bg-green-500/10 disabled:opacity-60"
      >
        {enviando ? "..." : "Preparo feito"}
      </button>
    </div>
  );
}

function NovoAgendamento({
  dia,
  hoje,
  veiculos,
  fechar,
}: {
  dia: string;
  hoje: string;
  veiculos: Veiculo[];
  fechar: () => void;
}) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [estadiaId, setEstadiaId] = useState("");
  const [data, setData] = useState(dia);
  const [hora, setHora] = useState("");
  const [retira, setRetira] = useState("");
  const [preparo, setPreparo] = useState(false);
  const [observacoes, setObservacoes] = useState("");
  const [erro, setErro] = useState("");
  const livres = veiculos.filter((v) => !v.agendado);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    iniciar(async () => {
      const r = await criarAgendamento({ estadiaId, data, hora, retira, preparo, observacoes });
      if (!r.ok) return setErro(r.erro);
      fechar();
      router.push(`/programacoes?data=${data}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={salvar} className="space-y-3 rounded-2xl border border-marca/40 bg-painel p-4">
      <div className="flex items-center justify-between">
        <p className="font-semibold">Novo agendamento de retirada</p>
        <button type="button" aria-label="Fechar" onClick={fechar} className="text-suave hover:text-texto">
          <X size={20} />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label htmlFor="ag-veiculo" className="mb-1 block text-sm text-suave">
            Veículo (no pátio) *
          </label>
          <select id="ag-veiculo" value={estadiaId} onChange={(e) => setEstadiaId(e.target.value)} className={`${campo} font-bold`}>
            <option value="">Escolha a placa</option>
            {livres.map((v) => (
              <option key={v.estadiaId} value={v.estadiaId}>
                {formatarPlaca(v.placa)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="ag-data" className="mb-1 block text-sm text-suave">
            Data *
          </label>
          <input id="ag-data" type="date" min={hoje} value={data} onChange={(e) => setData(e.target.value)} className={campo} />
        </div>
        <div>
          <label htmlFor="ag-hora" className="mb-1 block text-sm text-suave">
            Hora
          </label>
          <input id="ag-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={campo} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="ag-retira" className="mb-1 block text-sm text-suave">
            Quem retira
          </label>
          <input
            id="ag-retira"
            list="quem-retira"
            value={retira}
            onChange={(e) => setRetira(e.target.value)}
            placeholder="Ex.: DRIVER, USECAR, nome da pessoa"
            className={`${campo} uppercase`}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="ag-obs" className="mb-1 block text-sm text-suave">
            Observação
          </label>
          <input id="ag-obs" value={observacoes} onChange={(e) => setObservacoes(e.target.value)} className={campo} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={preparo} onChange={(e) => setPreparo(e.target.checked)} className="h-4 w-4 accent-[#ff6b1a]" />
        Precisa de preparo / lavagem antes da retirada
      </label>
      {erro && (
        <p role="alert" className="text-sm text-perigo">
          {erro}
        </p>
      )}
      <button
        disabled={enviando}
        className="rounded-lg bg-marca px-6 py-2.5 font-semibold text-black hover:bg-marca-forte disabled:opacity-60"
      >
        {enviando ? "Agendando..." : "Agendar"}
      </button>
    </form>
  );
}

function JanelaAcao({
  modal: { tipo, ag },
  hoje,
  veiculos,
  fechar,
}: {
  modal: NonNullable<Modal>;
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
  const [condutor, setCondutor] = useState(ag.retira ?? "");
  const [novaData, setNovaData] = useState(ag.data < hoje ? hoje : ag.data);
  const [novaHora, setNovaHora] = useState(ag.hora ?? "");
  const [novoVeiculo, setNovoVeiculo] = useState("");

  const titulos = {
    retirado: "Confirmar retirada (registra a saída do pátio)",
    nao: "Não retirou",
    reagendar: "Reagendar",
    trocar: "Trocar o carro deste agendamento",
    cancelar: "Cancelar agendamento",
  };

  function confirmar() {
    setErro("");
    iniciar(async () => {
      let r: Resultado;
      if (tipo === "retirado") r = await confirmarRetirada(ag.id, { saida, como, condutor });
      else if (tipo === "nao") r = await naoRetirou(ag.id, motivo);
      else if (tipo === "reagendar") r = await reagendar(ag.id, novaData, novaHora, motivo);
      else if (tipo === "trocar") r = await trocarVeiculo(ag.id, novoVeiculo, motivo);
      else r = await cancelarAgendamento(ag.id, motivo);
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
            <p className="font-semibold">{titulos[tipo]}</p>
            <p className="text-sm text-suave">
              {formatarPlaca(ag.placa)} · {formatarDia(ag.data)} {ag.hora ?? ""} · {ag.retira ?? ""}
            </p>
          </div>
          <button aria-label="Fechar" onClick={fechar} className="text-suave hover:text-texto">
            <X size={20} />
          </button>
        </div>

        {tipo === "retirado" && (
          <>
            {ag.preparo && !ag.preparoFeito && (
              <p className="flex gap-2 rounded-lg border border-marca/40 bg-marca/10 p-2 text-sm text-marca">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" /> O preparo/lavagem não foi marcado como feito.
              </p>
            )}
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

        {tipo === "reagendar" && (
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Nova data *">
              <input type="date" min={hoje} value={novaData} onChange={(e) => setNovaData(e.target.value)} className={campo} />
            </Campo>
            <Campo rotulo="Nova hora">
              <input type="time" value={novaHora} onChange={(e) => setNovaHora(e.target.value)} className={campo} />
            </Campo>
          </div>
        )}

        {tipo === "trocar" && (
          <Campo rotulo="Novo veículo (no pátio) *">
            <select value={novoVeiculo} onChange={(e) => setNovoVeiculo(e.target.value)} className={`${campo} font-bold`}>
              <option value="">Escolha a placa</option>
              {veiculos
                .filter((v) => !v.agendado && v.estadiaId !== ag.estadiaId)
                .map((v) => (
                  <option key={v.estadiaId} value={v.estadiaId}>
                    {formatarPlaca(v.placa)}
                  </option>
                ))}
            </select>
          </Campo>
        )}

        {tipo !== "retirado" && (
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
