// Nota fiscal de serviço (Nota Paulistana / NFS-e São Paulo, layout 2 com IBS e CBS).
// Regras puras (sem banco): validação de CPF/CNPJ, cálculo dos impostos e texto da discriminação.
// Sem imports: este arquivo também roda direto nos testes (npm test).
const centavos = (v: number) => Math.round(v * 100) / 100;

export type Pessoa = {
  documento: string; // CPF ou CNPJ, só números
  razao: string;
  email: string;
  cep: string; // só números
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  ibge: string; // código do município (vem da busca por CEP)
};

export const PESSOA_VAZIA: Pessoa = {
  documento: "",
  razao: "",
  email: "",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  uf: "",
  ibge: "",
};

export type ConfigFiscal = {
  prestadorDocumento: string;
  prestadorRazao: string;
  prestadorInscricaoMunicipal: string;
  issAliquota: number; // %
  ibsAliquota: number; // %
  cbsAliquota: number; // %
  nbs: string;
  classificacaoTributaria: string;
  indicadorOperacao: string;
  textoFinal: string; // vai no fim da discriminação (ex.: dados para pagamento)
};

export const FISCAL_PADRAO: ConfigFiscal = {
  prestadorDocumento: "28771680000166",
  prestadorRazao: "FUTSHOW QUADRAS SOCIETY EIRELI",
  prestadorInscricaoMunicipal: "",
  issAliquota: 5,
  ibsAliquota: 0.1,
  cbsAliquota: 0.9,
  nbs: "106043000",
  classificacaoTributaria: "000001",
  indicadorOperacao: "030104",
  textoFinal: "",
};

export const soNumeros = (v: string) => v.replace(/\D/g, "");

/** Lê um objeto qualquer (do banco) como Pessoa, sem deixar campo faltando. */
export function lerPessoa(v: unknown): Pessoa | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const p = { ...PESSOA_VAZIA };
  for (const k of Object.keys(PESSOA_VAZIA) as (keyof Pessoa)[]) p[k] = typeof o[k] === "string" ? (o[k] as string) : "";
  return p;
}

/** Lê a configuração fiscal salva, completando com o padrão o que faltar ou estiver inválido. */
export function lerConfigFiscal(v: unknown): ConfigFiscal {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const c = { ...FISCAL_PADRAO };
  for (const k of Object.keys(FISCAL_PADRAO) as (keyof ConfigFiscal)[]) {
    const padrao = FISCAL_PADRAO[k];
    if (typeof padrao === "number") {
      const n = Number(o[k]);
      if (o[k] !== undefined && o[k] !== null && Number.isFinite(n) && n >= 0 && n <= 100) (c[k] as number) = n;
    } else if (typeof o[k] === "string") {
      (c[k] as string) = o[k] as string;
    }
  }
  return c;
}

function cpfValido(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const dv = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(cpf[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(cpf[9]) && dv(10) === Number(cpf[10]);
}

function cnpjValido(cnpj: string): boolean {
  if (!/^\d{14}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false;
  const dv = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = pesos.reduce((t, p, i) => t + Number(cnpj[i]) * p, 0);
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(cnpj[12]) && dv(13) === Number(cnpj[13]);
}

export function documentoValido(doc: string): boolean {
  const d = soNumeros(doc);
  return d.length === 11 ? cpfValido(d) : cnpjValido(d);
}

export function formatarDocumento(doc: string): string {
  const d = soNumeros(doc);
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  return doc;
}

export const formatarCep = (cep: string) => soNumeros(cep).replace(/^(\d{5})(\d{3})$/, "$1-$2");

/** O que falta preencher numa pessoa (tomador/destinatário) para a nota. */
export function faltasPessoa(p: Pessoa | null, quem: string): string[] {
  if (!p) return [`${quem}: não preenchido`];
  const f: string[] = [];
  if (!documentoValido(p.documento)) f.push(`${quem}: CPF/CNPJ inválido`);
  if (!p.razao.trim()) f.push(`${quem}: razão social`);
  if (!/^\d{8}$/.test(soNumeros(p.cep))) f.push(`${quem}: CEP`);
  if (!p.logradouro.trim()) f.push(`${quem}: endereço`);
  if (!p.numero.trim()) f.push(`${quem}: número`);
  if (!p.cidade.trim()) f.push(`${quem}: cidade`);
  if (!/^[A-Z]{2}$/.test(p.uf.trim().toUpperCase())) f.push(`${quem}: UF`);
  return f;
}

export const enderecoEmLinha = (p: Pessoa) =>
  [
    [p.logradouro, p.numero].filter(Boolean).join(", "),
    p.complemento,
    p.bairro,
    [p.cidade, p.uf].filter(Boolean).join(" - "),
    p.cep ? `CEP ${formatarCep(p.cep)}` : "",
  ]
    .filter((x) => x && x.trim())
    .join(" · ");

export type Impostos = {
  valorServicos: number;
  iss: number;
  baseIbsCbs: number; // valor dos serviços sem o ISS
  ibs: number;
  cbs: number;
};

/** ISS sobre o valor dos serviços; IBS e CBS sobre a base sem o ISS (como na nota modelo de 29/11/2026). */
export function calcularImpostos(valorServicos: number, c: ConfigFiscal): Impostos {
  const iss = centavos((valorServicos * c.issAliquota) / 100);
  const baseIbsCbs = centavos(valorServicos - iss);
  return {
    valorServicos: centavos(valorServicos),
    iss,
    baseIbsCbs,
    ibs: centavos((baseIbsCbs * c.ibsAliquota) / 100),
    cbs: centavos((baseIbsCbs * c.cbsAliquota) / 100),
  };
}

const reais = (v: number) => `R$ ${v.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;

export type FormatoDiscriminacao = "ticket" | "detalhado";

/** Stellantis Ticket: formato da NFS-e 5853 (sem valores por linha). */
export const formatoDoCliente = (cliente: string): FormatoDiscriminacao => (cliente === "STELLANTIS_TICKET" ? "ticket" : "detalhado");

/**
 * Texto da discriminação.
 * - "ticket" (como a NFS-e 5853 de 02/12/2026): "Ordem de Serviço: X", duas linhas em branco, "Placa:Y",
 *   uma linha em branco e um serviço por linha, sem valores (o total vai no campo próprio da nota).
 * - "detalhado": OS, veículo e cada serviço/peça com o valor.
 * O texto final da configuração vai no fim, nos dois formatos.
 */
export function montarDiscriminacao(
  o: { os: string | null; placa: string; itens: { descricao: string; quantidade: number; valor_unitario: number }[] },
  c: ConfigFiscal,
  formato: FormatoDiscriminacao = "detalhado",
): string {
  const linhas: string[] = [];
  if (formato === "ticket") {
    if (o.os) linhas.push(`Ordem de Serviço: ${o.os}`, "", "");
    linhas.push(`Placa:${o.placa}`, "");
    o.itens.forEach((i) => linhas.push(i.descricao));
  } else {
    if (o.os) linhas.push(`OS - ${o.os}`);
    linhas.push(`VEÍCULO ${o.placa}`);
    o.itens.forEach((i, n) => linhas.push(`${n + 1} - ${i.descricao} - ${reais(centavos(i.quantidade * i.valor_unitario))}`));
  }
  if (c.textoFinal.trim()) linhas.push("", c.textoFinal.trim());
  return linhas.join("\n");
}
