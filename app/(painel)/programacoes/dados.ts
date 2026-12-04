import "server-only";
import { mostrarHorario, blocoDe, type Bloco, type SituacaoProgramacao, type TipoProgramacao } from "@/lib/programacao";
import type { Categoria } from "@/lib/tipos";

export type Programacao = {
  id: string;
  estadiaId: string;
  data: string;
  horario: string;
  retira: string | null; // quem retira, ou o serviço a fazer
  observacoes: string | null;
  historico: string | null;
  situacao: SituacaoProgramacao;
  tipo: TipoProgramacao;
  bloco: Bloco;
  placa: string;
  modelo: string;
};

export const CAMPOS =
  "id, estadia_id, data, hora, hora_texto, tipo, retira, observacoes, historico, situacao, estadias(categoria, veiculos(placa, modelo))";

type Linha = {
  id: string;
  estadia_id: string;
  data: string;
  hora: string | null;
  hora_texto: string | null;
  tipo: TipoProgramacao;
  retira: string | null;
  observacoes: string | null;
  historico: string | null;
  situacao: SituacaoProgramacao;
  estadias: { categoria: Categoria; veiculos: { placa: string; modelo: string | null } | null } | null;
};

export const paraProgramacoes = (linhas: unknown[] | null): Programacao[] =>
  ((linhas ?? []) as Linha[]).map((l) => ({
    id: l.id,
    estadiaId: l.estadia_id,
    data: l.data,
    horario: mostrarHorario(l.hora, l.hora_texto),
    retira: l.retira,
    observacoes: l.observacoes,
    historico: l.historico,
    situacao: l.situacao,
    tipo: l.tipo,
    bloco: blocoDe(l.tipo, l.estadias?.categoria ?? "SEMINOVO"),
    placa: l.estadias?.veiculos?.placa ?? "",
    modelo: l.estadias?.veiculos?.modelo ?? "",
  }));
