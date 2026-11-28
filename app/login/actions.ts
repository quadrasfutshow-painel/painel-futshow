"use server";

import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { acessoAtual } from "@/lib/acesso";
import { loginParaEmail } from "@/lib/telas";

export type EstadoLogin = { erro?: string };

// Aceita e-mail ou usuário (ex.: "weslley").
export async function entrar(_estado: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  if (!supabaseConfigurado) {
    return { erro: "O banco de dados ainda não foi configurado." };
  }

  const login = String(formData.get("email") ?? "").trim();
  const senha = String(formData.get("senha") ?? "");
  if (!login || !senha) {
    return { erro: "Informe usuário (ou e-mail) e senha." };
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({ email: loginParaEmail(login), password: senha });
  if (error) {
    if (/banned/i.test(error.message)) return { erro: "Este acesso está desativado. Fale com o administrador." };
    return { erro: "Usuário ou senha incorretos." };
  }

  redirect("/");
}

export async function sair() {
  if (supabaseConfigurado) {
    const supabase = await criarClienteServidor();
    await supabase.auth.signOut();
  }
  redirect("/login");
}

export type EstadoTroca = { erro?: string };

// Primeiro acesso (ou senha redefinida): a pessoa cria a própria senha.
export async function trocarSenha(_estado: EstadoTroca, formData: FormData): Promise<EstadoTroca> {
  const senha = String(formData.get("senha") ?? "");
  const confirma = String(formData.get("confirma") ?? "");
  if (senha.length < 8) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
  if (senha !== confirma) return { erro: "As duas senhas não são iguais." };

  const eu = await acessoAtual();
  if (!eu) return { erro: "Sessão expirada. Entre novamente." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error) {
    if (/same|different/i.test(error.message)) return { erro: "Escolha uma senha diferente da provisória." };
    return { erro: "Não foi possível trocar a senha. Tente outra." };
  }

  const admin = criarClienteAdmin();
  if (admin) await admin.from("perfis").update({ trocar_senha: false }).eq("id", eu.id);
  redirect("/");
}
