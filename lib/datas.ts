// Tudo no horário de São Paulo (sem horário de verão desde 2019: sempre -03:00).
export const FUSO = "America/Sao_Paulo";
const OFFSET = "-03:00";

const partes = (data: Date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: FUSO,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(data)
      .map((p) => [p.type, p.value]),
  );

// "2026-11-27" (dia em São Paulo)
export function dataSP(data: Date = new Date()): string {
  const p = partes(data);
  return `${p.year}-${p.month}-${p.day}`;
}

// Valor para <input type="datetime-local">: "2026-11-27T15:30"
export function agoraParaInput(data: Date = new Date()): string {
  const p = partes(data);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// "2026-11-27T15:30" digitado na tela → instante ISO em São Paulo.
export function inputParaISO(valor: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) return null;
  const d = new Date(`${valor}:00${OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// Início do dia de hoje em São Paulo, como ISO (para filtrar "entradas de hoje").
export function inicioDoDiaISO(data: Date = new Date()): string {
  return new Date(`${dataSP(data)}T00:00:00${OFFSET}`).toISOString();
}

// Dias no pátio contando o dia da entrada e o de hoje (ou da saída). Ex.: 20/11 → 22/11 = 3.
export function diasNoPatio(entradaISO: string, ateISO?: string | null): number {
  const inicio = new Date(`${dataSP(new Date(entradaISO))}T12:00:00${OFFSET}`);
  const fim = new Date(`${dataSP(ateISO ? new Date(ateISO) : new Date())}T12:00:00${OFFSET}`);
  return Math.max(1, Math.round((fim.getTime() - inicio.getTime()) / 86_400_000) + 1);
}

// "2026-11-27" → "27/11/2026"
export function formatarDia(dia: string): string {
  const [a, m, d] = dia.split("-");
  return `${d}/${m}/${a}`;
}

export function formatarDataHora(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatarHora(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatarDinheiro(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
