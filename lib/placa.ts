// Placas aceitas: antiga (ABC1234) e Mercosul (ABC1D23).
// Gravamos sempre sem traço e em maiúsculas — a mesma regra do banco.
const FORMATO = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;

export function normalizarPlaca(valor: string): string {
  return valor.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function placaValida(valor: string): boolean {
  return FORMATO.test(normalizarPlaca(valor));
}

// Exibição: antiga com traço (ABC-1234); Mercosul sem traço (ABC1D23).
export function formatarPlaca(placa: string): string {
  const p = normalizarPlaca(placa);
  return /^[A-Z]{3}[0-9]{4}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3)}` : p;
}
