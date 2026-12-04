// Telas que podem ser liberadas por usuário (chave = endereço da tela).
export const TELAS = [
  { chave: "dashboard", nome: "Dashboard", href: "/" },
  { chave: "entradas", nome: "Entradas", href: "/entradas" },
  { chave: "aprovacao", nome: "Aprovação", href: "/aprovacao" },
  { chave: "veiculos", nome: "Veículos", href: "/veiculos" },
  { chave: "programacoes", nome: "Programações", href: "/programacoes" },
  { chave: "saidas", nome: "Saídas", href: "/saidas" },
  { chave: "orcamentos", nome: "Orçamentos", href: "/orcamentos" },
  { chave: "oficina", nome: "Oficina", href: "/oficina" },
  { chave: "financeiro", nome: "Financeiro", href: "/financeiro" },
  { chave: "relatorios", nome: "Relatórios", href: "/relatorios" },
  { chave: "usuarios", nome: "Usuários", href: "/usuarios" },
  { chave: "configuracoes", nome: "Configurações", href: "/configuracoes" },
] as const;

export type Tela = (typeof TELAS)[number]["chave"];
export const TODAS_AS_TELAS = TELAS.map((t) => t.chave) as Tela[];

// Atalhos para marcar as telas de uma vez (decididos em 28/11/2026).
export const ATALHOS: { nome: string; telas: Tela[]; verValores: boolean }[] = [
  { nome: "Portaria", telas: ["entradas", "saidas", "veiculos", "programacoes"], verValores: false },
  { nome: "Só saídas", telas: ["saidas"], verValores: false },
  { nome: "Aprovador", telas: ["aprovacao", "veiculos", "programacoes"], verValores: true },
  { nome: "Oficina", telas: ["orcamentos", "oficina", "veiculos"], verValores: false },
  { nome: "Financeiro", telas: ["financeiro", "veiculos", "orcamentos", "oficina"], verValores: true },
  { nome: "Tudo", telas: TODAS_AS_TELAS.filter((t) => t !== "usuarios"), verValores: true },
];

// Login sem "@" vira um e-mail interno (o Supabase exige e-mail; nenhuma mensagem é enviada).
export const DOMINIO_INTERNO = "usuarios.guinaspark.local";
export function loginParaEmail(login: string): string {
  const l = login.trim().toLowerCase();
  return l.includes("@") ? l : `${l}@${DOMINIO_INTERNO}`;
}
