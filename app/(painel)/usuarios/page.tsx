import { exigirTela } from "@/lib/acesso";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { DOMINIO_INTERNO, type Tela } from "@/lib/telas";
import { GerenciarUsuarios, type Usuario } from "./gerenciar-usuarios";

export default async function Usuarios() {
  const eu = await exigirTela("usuarios");
  const admin = criarClienteAdmin();

  if (!admin) {
    return (
      <div className="rounded-2xl border border-marca/40 bg-marca/10 p-6 text-sm text-marca">
        <p className="font-semibold">Falta configurar a chave secreta do Supabase.</p>
        <p className="mt-2">
          Para criar acessos, o painel precisa da variável <code>SUPABASE_SECRET_KEY</code> no arquivo{" "}
          <code>.env.local</code> (no computador) e nas variáveis da Vercel (no site). Ela nunca vai para o navegador.
        </p>
      </div>
    );
  }

  const [{ data: perfis }, { data: contas }] = await Promise.all([
    admin.from("perfis").select("id, nome, login, telas, ver_valores, admin, ativo, trocar_senha").order("nome"),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const ultimos = new Map((contas?.users ?? []).map((u) => [u.id, { email: u.email ?? "", ultimo: u.last_sign_in_at ?? null }]));

  const usuarios: Usuario[] = (perfis ?? []).map((p) => {
    const conta = ultimos.get(p.id as string);
    const email = conta?.email ?? "";
    return {
      id: p.id as string,
      nome: (p.nome as string) ?? "",
      login: (p.login as string) ?? (email.endsWith(`@${DOMINIO_INTERNO}`) ? email.split("@")[0] : email),
      telas: (p.telas ?? []) as Tela[],
      verValores: Boolean(p.ver_valores),
      admin: Boolean(p.admin),
      ativo: p.ativo !== false,
      trocarSenha: Boolean(p.trocar_senha),
      ultimoAcesso: conta?.ultimo ?? null,
    };
  });

  return <GerenciarUsuarios usuarios={usuarios} meuId={eu.id} />;
}
