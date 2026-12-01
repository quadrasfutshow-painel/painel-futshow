export type Categoria = "0KM" | "SEMINOVO";

export const NOME_CATEGORIA: Record<Categoria, string> = {
  "0KM": "0 KM",
  SEMINOVO: "Seminovo",
};

export type Situacao = "aguardando_aprovacao" | "no_patio" | "saiu" | "cancelada";

export const NOME_SITUACAO: Record<Situacao, string> = {
  aguardando_aprovacao: "Aguardando aprovação",
  no_patio: "No pátio",
  saiu: "Saiu",
  cancelada: "Cancelada",
};

// Linha de estadia como vem do banco (com a placa do veículo e as fotos).
export type EstadiaComVeiculo = {
  id: string;
  categoria: Categoria;
  entrada_em: string;
  avaria: boolean;
  avaria_descricao: string | null;
  observacoes: string | null;
  situacao: Situacao;
  veiculos: { placa: string } | null;
  estadia_fotos: { caminho: string }[];
};

// Aberto → Enviado → Pendente (aprovado) → Em serviço → Finalizado → Pago; ou Cancelado.
// (No banco: aprovado = "Pendente" e concluido = "Finalizado", como na planilha.)
export type SituacaoOrcamento = "aberto" | "enviado" | "aprovado" | "em_servico" | "concluido" | "pago" | "cancelado";

export const SITUACOES_ORCAMENTO: SituacaoOrcamento[] = ["aberto", "enviado", "aprovado", "em_servico", "concluido", "pago", "cancelado"];

export const NOME_SITUACAO_ORCAMENTO: Record<SituacaoOrcamento, string> = {
  aberto: "Aberto",
  enviado: "Enviado",
  aprovado: "Pendente",
  em_servico: "Em serviço",
  concluido: "Finalizado",
  pago: "Pago",
  cancelado: "Cancelado",
};

export const DICA_SITUACAO_ORCAMENTO: Record<SituacaoOrcamento, string> = {
  aberto: "criado, ainda não enviado",
  enviado: "aguardando aprovação do cliente",
  aprovado: "aprovado, aguardando começar",
  em_servico: "na oficina",
  concluido: "serviço terminado",
  pago: "pagamento recebido",
  cancelado: "não vai ser feito",
};

export const COR_SITUACAO_ORCAMENTO: Record<SituacaoOrcamento, string> = {
  aberto: "bg-yellow-500/15 text-yellow-400",
  enviado: "bg-orange-500/15 text-orange-400",
  aprovado: "bg-violet-500/15 text-violet-400",
  em_servico: "bg-sky-500/15 text-sky-400",
  concluido: "bg-marca/15 text-marca",
  pago: "bg-green-500/15 text-green-400",
  cancelado: "bg-perigo/15 text-perigo",
};

export type ClienteOrcamento = "STELLANTIS" | "STELLANTIS_TICKET" | "USECAR" | "VIA_BRASIL" | "DESMOB" | "PARTICULAR";

export const CLIENTES_ORCAMENTO: ClienteOrcamento[] = ["STELLANTIS", "STELLANTIS_TICKET", "USECAR", "VIA_BRASIL", "DESMOB", "PARTICULAR"];

export const NOME_CLIENTE: Record<ClienteOrcamento, string> = {
  STELLANTIS: "Stellantis",
  STELLANTIS_TICKET: "Stellantis Ticket",
  USECAR: "Usecar",
  VIA_BRASIL: "Via Brasil",
  DESMOB: "Desmob",
  PARTICULAR: "Particular",
};

/** Entra no relatório da oficina: Ticket sempre (a aprovação é no portal); os demais depois de aprovados. */
export function contaNaOficina(cliente: ClienteOrcamento, situacao: SituacaoOrcamento): boolean {
  if (situacao === "cancelado") return false;
  if (cliente === "STELLANTIS_TICKET") return true;
  return !["aberto", "enviado"].includes(situacao);
}

export type ItemOrcamento = { quantidade: number; descricao: string; valor_unitario: number };

export type Tarifa ={ id: string; nome: string; valor: number };

export type Resultado<T = undefined> = { ok: true; dados: T } | { ok: false; erro: string };
