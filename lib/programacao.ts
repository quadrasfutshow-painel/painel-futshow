// Programações: os 3 blocos da folha (cores da folha que a equipe já usava).

export type Bloco = "0KM" | "SEMINOVO" | "SERVICO";
export type TipoProgramacao = "retirada" | "servico";
export type SituacaoProgramacao = "agendado" | "nao_retirado" | "retirado" | "cancelado" | "feito";

export const BLOCOS: { chave: Bloco; nome: string; cor: string }[] = [
  { chave: "0KM", nome: "Carros 0 KM", cor: "#4f9a42" },
  { chave: "SEMINOVO", nome: "Seminovos", cor: "#b5d9e8" },
  { chave: "SERVICO", nome: "Serviços / preparação", cor: "#7ba4dc" },
];

export const blocoDe = (tipo: TipoProgramacao, categoria: "0KM" | "SEMINOVO"): Bloco =>
  tipo === "servico" ? "SERVICO" : categoria;

/** "9:00", "0930", "14h" viram hora; o resto ("BOLSÃO") fica como texto. */
export function lerHorario(v: string): { hora: string | null; hora_texto: string | null } {
  const t = v.trim().toUpperCase().slice(0, 20);
  if (!t) return { hora: null, hora_texto: null };
  const m = /^([0-9]{1,2})[:H]?([0-9]{2})?H?$/.exec(t);
  const [h, min] = m ? [Number(m[1]), Number(m[2] ?? 0)] : [99, 99];
  if (h > 23 || min > 59) return { hora: null, hora_texto: t };
  return { hora: `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`, hora_texto: null };
}

export const mostrarHorario = (hora: string | null, texto: string | null) => hora?.slice(0, 5) ?? texto ?? "";
