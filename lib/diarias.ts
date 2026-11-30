// =====================================================================
// Cálculo da cobrança mensal (medição do cliente — PROJETO.md, seção 6)
//
// Vale para 0 KM e Seminovos; o que muda entre eles são os valores e os serviços.
// 1. Cobra cada NOITE no pátio: conta o dia da entrada, não conta o dia da saída.
// 2. Carro no pátio no fim do mês paga o mês inteiro (conta até o último dia, inclusive).
// 3. Carência: as primeiras N noites de cada passagem são grátis, mesmo atravessando a
//    virada do mês (entrou 31/10 → carência 31/10, 01/11 e 02/11). Nunca fica negativo.
// 4. Serviços de ENTRADA: cobrados uma vez, no mês em que o carro entrou (Seminovos).
// 5. Serviços de SAÍDA: cobrados no mês em que o carro saiu, mesmo com 0 diárias.
// 6. Mudança no valor da diária vale só dali para frente.
// 7. Cada nova entrada (carro que saiu e voltou) é uma nova passagem: nova carência e
//    novos serviços de entrada.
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

/** Serviços cobrados (nome → valor em reais). */
export type Servicos = Record<string, number>;

export type CalculoMes = {
  inicio: string; // 1º dia cobrado no mês (entrada ou dia 1º)
  fim: string; // data final do período (saída; ou último dia considerado, se no pátio)
  qtdDiarias: number; // noites no mês
  carencia: number; // noites de carência dentro do mês
  diaria: number | null; // valor da diária (o último do período, se mudou)
  descontoCarencia: number; // carência × diária (como na planilha do cliente)
  valorDiarias: number; // diárias cobradas, já sem a carência (nunca negativo)
  servicosEntrada: Servicos | null; // só no mês em que o carro entrou
  servicosSaida: Servicos | null; // só no mês em que o carro saiu
  totalServicos: number;
  total: number;
  trechos: Trecho[]; // noites cobradas agrupadas por valor
  semValor: number; // noites cobradas sem diária definida (não deveria acontecer)
  entrouNoMes: boolean;
  saiuNoMes: boolean;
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

export function somaServicos(...grupos: (Servicos | null | undefined)[]): number {
  return centavos(grupos.reduce((s, g) => s + Object.values(g ?? {}).reduce((t, v) => t + v, 0), 0));
}

/**
 * Calcula UMA estadia dentro de UM mês. Devolve null se ela não tem nada a cobrar no mês.
 * @param ate  para carro no pátio: último dia considerado (fim do mês no fechamento; "hoje" na previsão).
 */
export function calcularMes(
  estadia: EstadiaParaCalculo,
  mes: string,
  opcoes: { carencia: number; entrada?: Servicos; saida?: Servicos; ate?: string },
): CalculoMes | null {
  const { inicio: inicioMes, fim: fimMes } = limitesDoMes(mes);
  const iniMes = paraNumero(inicioMes);
  const fimMesN = paraNumero(fimMes);
  const entrada = paraNumero(estadia.entrada);
  const saida = estadia.saida ? paraNumero(estadia.saida) : null;

  if (entrada > fimMesN) return null;
  if (saida !== null && saida < iniMes) return null;

  const entrouNoMes = entrada >= iniMes;
  const saiuNoMes = saida !== null && saida <= fimMesN;
  const de = Math.max(entrada, iniMes);
  // Noites vão de "de" até a véspera de "limite".
  const ultimoNoPatio = Math.min(paraNumero(opcoes.ate ?? fimMes), fimMesN);
  const limite = saiuNoMes ? (saida as number) : saida !== null ? fimMesN + 1 : ultimoNoPatio + 1;
  const qtd = Math.max(0, limite - de);
  const fimExibido = saiuNoMes ? (saida as number) : saida !== null ? fimMesN : ultimoNoPatio;

  const valores = [...estadia.diarias]
    .map((d) => ({ valor: d.valor, desde: paraNumero(d.desde) }))
    .sort((a, b) => a.desde - b.desde);
  const valorNoDia = (n: number): number | null => {
    let atual: number | null = null;
    for (const v of valores) if (v.desde <= n) atual = v.valor;
    return atual;
  };

  const trechos: Trecho[] = [];
  let semValor = 0;
  let carencia = 0;
  for (let n = de; n < limite; n++) {
    // As primeiras noites da passagem são carência, mesmo que caiam no mês seguinte.
    if (n - entrada < opcoes.carencia) {
      carencia++;
      continue;
    }
    const valor = valorNoDia(n);
    if (valor === null) {
      semValor++;
      continue;
    }
    const ultimo = trechos[trechos.length - 1];
    if (ultimo && ultimo.valor === valor && paraNumero(ultimo.ate) === n - 1) {
      ultimo.ate = paraDia(n);
      ultimo.dias++;
    } else {
      trechos.push({ de: paraDia(n), ate: paraDia(n), dias: 1, valor, subtotal: 0 });
    }
  }
  for (const t of trechos) t.subtotal = centavos(t.dias * t.valor);

  const servicosEntrada = entrouNoMes && opcoes.entrada ? { ...opcoes.entrada } : null;
  const servicosSaida = saiuNoMes && opcoes.saida ? { ...opcoes.saida } : null;
  if (qtd === 0 && !servicosEntrada && !servicosSaida) return null;

  const diaria = valorNoDia(Math.max(de, limite - 1)) ?? valorNoDia(de);
  const valorDiarias = centavos(trechos.reduce((s, t) => s + t.subtotal, 0));
  const totalServicos = somaServicos(servicosEntrada, servicosSaida);
  return {
    inicio: paraDia(de),
    fim: paraDia(fimExibido),
    qtdDiarias: qtd,
    carencia,
    diaria,
    descontoCarencia: centavos(carencia * (diaria ?? 0)),
    valorDiarias,
    servicosEntrada,
    servicosSaida,
    totalServicos,
    total: centavos(valorDiarias + totalServicos),
    trechos,
    semValor,
    entrouNoMes,
    saiuNoMes,
  };
}
