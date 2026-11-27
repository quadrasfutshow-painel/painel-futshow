import { criarClienteServidor } from "@/lib/supabase/server";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { Estrutura } from "./estrutura";

export default async function LayoutPainel({ children }: LayoutProps<"/">) {
  let usuario = "Modo de teste (sem login)";

  if (supabaseConfigurado) {
    const supabase = await criarClienteServidor();
    const { data } = await supabase.auth.getClaims();
    usuario = String(data?.claims?.email ?? "Usuário");
  }

  return <Estrutura usuario={usuario}>{children}</Estrutura>;
}
