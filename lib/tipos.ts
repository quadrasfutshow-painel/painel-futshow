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

export type Tarifa = { id: string; nome: string; valor: number };

export type Resultado<T = undefined> = { ok: true; dados: T } | { ok: false; erro: string };
