import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { TELAS, TODAS_AS_TELAS, type Tela } from "@/lib/telas";

export type Acesso = {
  id: string;
  nome: string;
  email: string;
  telas: Tela[];
  verValores: boolean;
  admin: boolean;
  trocarSenha: boolean;
};

// Quem está logado e o que pode usar (lido uma vez por página).
export const acessoAtual = cache(async (): Promise<Acesso | null> => {
  if (!supabaseConfigurado) return null;
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub as string | undefined;
  if (!id) return null;

  const { data: p, error } = await supabase
    .from("perfis")
    .select("nome, telas, ver_valores, admin, ativo, trocar_senha")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    // Script do banco de usuários ainda não rodado: mantém o funcionamento antigo (tudo liberado).
    return { id, nome: "", email: String(data?.claims?.email ?? ""), telas: TODAS_AS_TELAS, verValores: true, admin: true, trocarSenha: false };
  }
  if (!p || p.ativo === false) return null;

  const admin = Boolean(p.admin);
  return {
    id,
    nome: (p.nome as string) ?? "",
    email: String(data?.claims?.email ?? ""),
    telas: admin ? TODAS_AS_TELAS : ((p.telas ?? []) as Tela[]),
    verValores: admin || Boolean(p.ver_valores),
    admin,
    trocarSenha: Boolean(p.trocar_senha),
  };
});

/** Bloqueia a página se a pessoa não tiver a tela liberada. */
export async function exigirTela(tela: Tela): Promise<Acesso> {
  const a = await acessoAtual();
  if (!a) redirect("/sem-acesso"); // logado, mas desativado ou sem perfil (sem login o proxy já manda para /login)
  if (a.trocarSenha) redirect("/trocar-senha");
  if (!a.telas.includes(tela)) redirect(primeiraTela(a));
  return a;
}

/** Para as ações (botões): mesma regra, mas devolve erro em vez de redirecionar. */
export async function podeUsar(tela: Tela): Promise<boolean> {
  const a = await acessoAtual();
  return Boolean(a && !a.trocarSenha && a.telas.includes(tela));
}

/** Libera a ação se a pessoa tiver pelo menos uma das telas (e, se pedido, puder ver valores). */
export async function podeUsarAlguma(telas: Tela[], exigeValores = false): Promise<boolean> {
  const a = await acessoAtual();
  if (!a || a.trocarSenha) return false;
  if (exigeValores && !a.verValores) return false;
  return telas.some((t) => a.telas.includes(t));
}

export function primeiraTela(a: Acesso): string {
  const t = TELAS.find((x) => a.telas.includes(x.chave) && x.chave !== "dashboard");
  if (a.telas.includes("dashboard")) return "/";
  return t ? t.href : "/sem-acesso";
}
