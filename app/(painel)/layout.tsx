import { redirect } from "next/navigation";
import { acessoAtual } from "@/lib/acesso";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { TELAS, TODAS_AS_TELAS } from "@/lib/telas";
import { Estrutura } from "./estrutura";

export default async function LayoutPainel({ children }: LayoutProps<"/">) {
  if (!supabaseConfigurado) {
    // Sem banco (só em desenvolvimento): mostra tudo para testar o layout.
    return (
      <Estrutura usuario="Modo de teste (sem login)" liberadas={TELAS.map((t) => t.href)}>
        {children}
      </Estrutura>
    );
  }

  const eu = await acessoAtual();
  if (!eu) redirect("/sem-acesso");
  if (eu.trocarSenha) redirect("/trocar-senha");

  const telas = eu.admin ? TODAS_AS_TELAS : eu.telas;
  const liberadas = TELAS.filter((t) => telas.includes(t.chave)).map((t) => t.href);
  return (
    <Estrutura usuario={eu.nome || eu.email} liberadas={liberadas}>
      {children}
    </Estrutura>
  );
}
