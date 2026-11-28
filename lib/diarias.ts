// =====================================================================
// Cálculo das diárias (regras confirmadas pelo usuário — PROJETO.md, seção 6)
//
// 1. Cobrança por mês de permanência (enviada no mês seguinte).
// 2. Contam o dia da entrada e o dia da saída.
// 3. Carência: os 3 primeiros dias de CADA estadia são grátis (forma A).
// 4. Cada nova entrada ganha nova carência.
// 5. A carência é contínua e atravessa a virada do mês.
// 6. Veículo ainda no pátio no fim do mês entra no fechamento com os dias daquele mês.
// 7. Mudança no valor da diária vale só dali para frente.
//
// Tudo em dias do calendário de São Paulo, no formato "AAAA-MM-DD".
// Este arquivo não depende de nada: é testado em tests/diarias.test.mjs.
// =====================================================================

export type ValorDiaria = { valor: number; desde: string }; // "desde" = AAAA-MM-DD

export type EstadiaParaCalculo = {
  entrada: string; // dia da entrada (AAAA-MM-DD)
  saida: string | null; // dia da saída; null = ainda no pátio
  diarias: ValorDiaria[];
};

export type Trecho = { de: string; ate: string; dias: number; valor: number; subtotal: number };

export type CalculoMes = {
  diasNoMes: number; // dias em que o carro esteve no pátio dentro do mês
  diasCarencia: number; // desses, quantos foram carência
  diasCobrados: number;
  total: number; // em reais, arredondado em centavos
  trechos: Trecho[]; // dias cobrados agrupados por valor de diária
  semValor: number; // dias cobrados sem diária definida (não deveria acontecer)
};

const UM_DIA = 86_400_000;

function paraNumero(dia: string): number {
  const [a, m, d] = dia.split("-").map(Number);
  return Date.UTC(a, m - 1, d) / UM_DIA;
}

function paraDia(n: number): string {
  return new Date(n * UM_DIA).toISOString().slice(0, 10);
}

// Primeiro e último dia do mês "AAAA-MM".
export function limitesDoMes(mes: string): { inicio: string; fim: string } {
  const [a, m] = mes.split("-").map(Number);
  const inicio = paraNumero(`${mes}-01`);
  const fim = Date.UTC(a, m, 1) / UM_DIA - 1; // véspera do dia 1º do mês seguinte
  return { inicio: paraDia(inicio), fim: paraDia(fim) };
}

export function centavos(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/**
 * Calcula as diárias de UMA estadia dentro de UM mês.
 * @param ate  para carro ainda no pátio: conta até este dia (fim do mês no fechamento; "hoje" na previsão).
 */
export function calcularMes(
  estadia: EstadiaParaCalculo,
  mes: string,
  opcoes: { carencia?: number; ate?: string } = {},
): CalculoMes {
  const carencia = opcoes.carencia ?? 3;
  const { inicio, fim } = limitesDoMes(mes);

  const entrada = paraNumero(estadia.entrada);
  const saidaOuLimite = estadia.saida ?? opcoes.ate ?? fim;
  const ultimoDiaEstadia = paraNumero(saidaOuLimite);
  const fimCarencia = entrada + carencia - 1; // último dia grátis

  const de = Math.max(entrada, paraNumero(inicio));
  const ate = Math.min(ultimoDiaEstadia, paraNumero(fim));

  const vazio: CalculoMes = { diasNoMes: 0, diasCarencia: 0, diasCobrados: 0, total: 0, trechos: [], semValor: 0 };
  if (ate < de) return vazio;

  const valores = [...estadia.diarias]
    .map((d) => ({ valor: d.valor, desde: paraNumero(d.desde) }))
    .sort((a, b) => a.desde - b.desde);
  const valorNoDia = (n: number): number | null => {
    let atual: number | null = null;
    for (const v of valores) if (v.desde <= n) atual = v.valor;
    return atual;
  };

  const r = { ...vazio, trechos: [] as Trecho[] };
  for (let n = de; n <= ate; n++) {
    r.diasNoMes++;
    if (n <= fimCarencia) {
      r.diasCarencia++;
      continue;
    }
    r.diasCobrados++;
    const valor = valorNoDia(n);
    if (valor === null) {
      r.semValor++;
      continue;
    }
    const ultimo = r.trechos[r.trechos.length - 1];
    if (ultimo && ultimo.valor === valor && paraNumero(ultimo.ate) === n - 1) {
      ultimo.ate = paraDia(n);
      ultimo.dias++;
    } else {
      r.trechos.push({ de: paraDia(n), ate: paraDia(n), dias: 1, valor, subtotal: 0 });
    }
  }

  for (const t of r.trechos) t.subtotal = centavos(t.dias * t.valor);
  r.total = centavos(r.trechos.reduce((s, t) => s + t.subtotal, 0));
  return r;
}
