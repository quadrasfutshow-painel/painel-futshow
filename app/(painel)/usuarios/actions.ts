"use server";

import { revalidatePath } from "next/cache";
import { acessoAtual } from "@/lib/acesso";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { TODAS_AS_TELAS, loginParaEmail, type Tela } from "@/lib/telas";
import type { Resultado } from "@/lib/tipos";

const SEM_CHAVE = "A chave secreta do Supabase (SUPABASE_SECRET_KEY) ainda não foi configurada.";
const BLOQUEIO = "876000h"; // ~100 anos = desativado

// Só quem tem a tela Usuários pode mexer em acessos.
async function preparar() {
  const eu = await acessoAtual();
  if (!eu || eu.trocarSenha || !eu.telas.includes("usuarios")) return { erro: "Sem permissão para gerenciar usuários." } as const;
  const admin = criarClienteAdmin();
  if (!admin) return { erro: SEM_CHAVE } as const;
  return { eu, admin } as const;
}

function validarSenha(senha: string): string | null {
  if (senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  return null;
}

function limparTelas(telas: string[]): Tela[] {
  return TODAS_AS_TELAS.filter((t) => telas.includes(t));
}

export type DadosNovoUsuario = {
  nome: string;
  login: string; // "weslley" ou um e-mail
  senha: string; // provisória
  telas: string[];
  verValores: boolean;
};

export async function criarUsuario(dados: DadosNovoUsuario): Promise<Resultado> {
  const p = await preparar();
  if ("erro" in p) return { ok: false, erro: p.erro as string };

  const nome = dados.nome.trim();
  const login = dados.login.trim().toLowerCase();
  if (!nome) return { ok: false, erro: "Informe o nome." };
  if (!/^[a-z0-9._-]{3,}$/.test(login) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login)) {
    return { ok: false, erro: "Login inválido. Use letras, números, ponto ou traço (ex.: weslley) ou um e-mail." };
  }
  const erroSenha = validarSenha(dados.senha);
  if (erroSenha) return { ok: false, erro: erroSenha };

  const { data, error } = await p.admin.auth.admin.createUser({
    email: loginParaEmail(login),
    password: dados.senha,
    email_confirm: true,
    user_metadata: { nome },
  });
  if (error || !data.user) {
    if (/already|registered|exists/i.test(error?.message ?? "")) return { ok: false, erro: "Já existe um usuário com esse login." };
    return { ok: false, erro: "Não foi possível criar o usuário." };
  }

  const { error: erroPerfil } = await p.admin
    .from("perfis")
    .upsert({
      id: data.user.id,
      nome,
      login,
      telas: limparTelas(dados.telas),
      ver_valores: dados.verValores,
      trocar_senha: true,
      ativo: true,
    });
  if (erroPerfil) return { ok: false, erro: "Usuário criado, mas não foi possível salvar as telas. Edite o acesso dele." };

  revalidatePath("/usuarios");
  return { ok: true, dados: undefined };
}

export async function salvarAcesso(
  id: string,
  dados: { nome: string; telas: string[]; verValores: boolean },
): Promise<Resultado> {
  const p = await preparar();
  if ("erro" in p) return { ok: false, erro: p.erro as string };
  if (!dados.nome.trim()) return { ok: false, erro: "Informe o nome." };
  const telas = limparTelas(dados.telas);
  if (id === p.eu.id && !telas.includes("usuarios") && !p.eu.admin) {
    return { ok: false, erro: "Você não pode tirar a tela Usuários de você mesmo." };
  }

  const { error } = await p.admin
    .from("perfis")
    .update({ nome: dados.nome.trim(), telas, ver_valores: dados.verValores })
    .eq("id", id);
  if (error) return { ok: false, erro: "Não foi possível salvar." };
  revalidatePath("/usuarios");
  return { ok: true, dados: undefined };
}

// Senha esquecida: nova senha provisória (a pessoa troca no próximo acesso).
export async function redefinirSenha(id: string, senha: string): Promise<Resultado> {
  const p = await preparar();
  if ("erro" in p) return { ok: false, erro: p.erro as string };
  const erroSenha = validarSenha(senha);
  if (erroSenha) return { ok: false, erro: erroSenha };

  const { error } = await p.admin.auth.admin.updateUserById(id, { password: senha });
  if (error) return { ok: false, erro: "Não foi possível redefinir a senha." };
  await p.admin.from("perfis").update({ trocar_senha: id !== p.eu.id }).eq("id", id);
  revalidatePath("/usuarios");
  return { ok: true, dados: undefined };
}

// Desativar bloqueia o login na hora; o histórico continua guardado. Nada é apagado.
export async function definirAtivo(id: string, ativo: boolean): Promise<Resultado> {
  const p = await preparar();
  if ("erro" in p) return { ok: false, erro: p.erro as string };
  if (id === p.eu.id) return { ok: false, erro: "Você não pode desativar o seu próprio usuário." };

  const { data: alvo } = await p.admin.from("perfis").select("admin").eq("id", id).maybeSingle();
  if (alvo?.admin) return { ok: false, erro: "O administrador principal não pode ser desativado." };

  const { error } = await p.admin.auth.admin.updateUserById(id, { ban_duration: ativo ? "none" : BLOQUEIO });
  if (error) return { ok: false, erro: "Não foi possível alterar o acesso." };
  await p.admin.from("perfis").update({ ativo }).eq("id", id);
  revalidatePath("/usuarios");
  return { ok: true, dados: undefined };
}
