import {
  CalendarClock,
  Car,
  ClipboardCheck,
  FileChartColumn,
  LayoutDashboard,
  LogIn,
  LogOut,
  ReceiptText,
  Settings,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type ItemMenu = {
  href: string;
  titulo: string;
  icone: LucideIcon;
};

// Ordem do menu definida no PROJETO.md (seção 4).
export const menu: ItemMenu[] = [
  { href: "/", titulo: "Dashboard", icone: LayoutDashboard },
  { href: "/entradas", titulo: "Entradas", icone: LogIn },
  { href: "/aprovacao", titulo: "Aprovação", icone: ClipboardCheck },
  { href: "/veiculos", titulo: "Veículos", icone: Car },
  { href: "/programacoes", titulo: "Programações", icone: CalendarClock },
  { href: "/saidas", titulo: "Saídas", icone: LogOut },
  { href: "/orcamentos", titulo: "Orçamentos", icone: ReceiptText },
  { href: "/oficina", titulo: "Oficina", icone: Wrench },
  { href: "/financeiro", titulo: "Financeiro", icone: Wallet },
  { href: "/relatorios", titulo: "Relatórios", icone: FileChartColumn },
  { href: "/usuarios", titulo: "Usuários", icone: Users },
  { href: "/configuracoes", titulo: "Configurações", icone: Settings },
];
