// Valores em reais digitados no padrão brasileiro: "1.234,56", "45", "45,5".
export function lerValor(texto: string): number {
  const limpo = texto.trim().replace(/\s/g, "");
  if (!limpo) return NaN;
  const normal = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  if (!/^\d+(\.\d{1,2})?$/.test(normal)) return NaN;
  return Number(normal);
}

// 45.5 → "45,50" (para colocar de volta num campo de texto)
export function valorParaCampo(valor: number): string {
  return valor.toFixed(2).replace(".", ",");
}

// Arredonda para centavos.
export function centavos(valor: number): number {
  return Math.round(valor * 100) / 100;
}
