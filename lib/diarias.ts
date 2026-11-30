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

// =====================================================================
// Regra do 0 KM (medição do cliente — PROJETO.md, seção 6.1)
//
// 1. Cobra cada NOITE no pátio: conta o dia da entrada, não conta o dia da saída.
// 2. Carro no pátio no fim do mês paga o mês inteiro (conta até o último dia, inclusive).
// 3. Carência (3 diárias) só no mês em que o carro entrou; nunca fica negativo.
// 4. Todo carro que SAI no mês paga os serviços de saída (checklist, lavagem, combustível,
//    abastecimento e movimentação), mesmo com 0 diárias.
// =====================================================================

export type Servicos0km = {
  checklist: number;
  lavagem: number;
  combustivel: number;
  abastecimento: number;
  movimentacao: number;
};

export type Calculo0km = {
  inicio: string; // 1º dia cobrado no mês (entrada ou dia 1º)
  fim: string; // data final do período (saída; ou último dia considerado, se no pátio)
  qtdDiarias: number; // noites no mês
  carencia: number; // diárias de carência descontadas (0 se entrou antes do mês)
  diaria: number | null; // valor da diária (o último do período, se mudou)
  descontoCarencia: number; // carência × diária (como na planilha do cliente)
  valorDiarias: number; // diárias cobradas, já sem a carência (nunca negativo)
  servicos: Servicos0km | null; // só para carro que saiu no mês
  totalServicos: number;
  total: number;
  trechos: Trecho[]; // noites cobradas agrupadas por valor
  semValor: number; // noites cobradas sem diária definida (não deveria acontecer)
  saiuNoMes: boolean;
};

export function somaServicos(s: Servicos0km | null): number {
  if (!s) return 0;
  return centavos(s.checklist + s.lavagem + s.combustivel + s.abastecimento + s.movimentacao);
}

/**
 * Calcula UMA estadia de 0 KM dentro de UM mês. Devolve null se ela não tem nada no mês.
 * @param ate  para carro no pátio: último dia considerado (fim do mês no fechamento; "hoje" na previsão).
 */
export function calcularMes0km(
  estadia: EstadiaParaCalculo,
  mes: string,
  opcoes: { carencia: number; servicos: Servicos0km; ate?: string },
): Calculo0km | null {
  const { inicio: inicioMes, fim: fimMes } = limitesDoMes(mes);
  const iniMes = paraNumero(inicioMes);
  const fimMesN = paraNumero(fimMes);
  const entrada = paraNumero(estadia.entrada);
  const saida = estadia.saida ? paraNumero(estadia.saida) : null;

  if (entrada > fimMesN) return null;
  if (saida !== null && saida < iniMes) return null;

  const saiuNoMes = saida !== null && saida <= fimMesN;
  const de = Math.max(entrada, iniMes);
  // Noites vão de "de" até a véspera de "limite".
  const ultimoNoPatio = Math.min(paraNumero(opcoes.ate ?? fimMes), fimMesN);
  const limite = saiuNoMes ? (saida as number) : saida !== null ? fimMesN + 1 : ultimoNoPatio + 1;
  const qtd = Math.max(0, limite - de);
  const fimExibido = saiuNoMes ? (saida as number) : saida !== null ? fimMesN : ultimoNoPatio;

  const entrouNoMes = entrada >= iniMes;
  const carencia = entrouNoMes ? opcoes.carencia : 0;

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
  // As primeiras "carencia" noites da estadia (que estão no mês da entrada) não são cobradas.
  for (let n = de; n < limite; n++) {
    if (n - entrada < carencia) continue;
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

  const diaria = valorNoDia(Math.max(de, limite - 1)) ?? valorNoDia(de);
  const valorDiarias = centavos(trechos.reduce((s, t) => s + t.subtotal, 0));
  const servicos = saiuNoMes ? { ...opcoes.servicos } : null;
  const totalServicos = somaServicos(servicos);

  if (qtd === 0 && !saiuNoMes) return null;
  return {
    inicio: paraDia(de),
    fim: paraDia(fimExibido),
    qtdDiarias: qtd,
    carencia,
    diaria,
    descontoCarencia: centavos(carencia * (diaria ?? 0)),
    valorDiarias,
    servicos,
    totalServicos,
    total: centavos(valorDiarias + totalServicos),
    trechos,
    semValor,
    saiuNoMes,
  };
}
