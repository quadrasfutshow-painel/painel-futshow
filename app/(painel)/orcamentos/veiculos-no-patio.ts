import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";

export type VeiculoNoPatio = { estadiaId: string; placa: string };

// Placas aprovadas que estão no pátio.
export async function veiculosNoPatio(): Promise<VeiculoNoPatio[]> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("estadias")
    .select("id, veiculos(placa)")
    .eq("situacao", "no_patio");
  return ((data ?? []) as unknown as { id: string; veiculos: { placa: string } | null }[])
    .map((e) => ({ estadiaId: e.id, placa: e.veiculos?.placa ?? "" }))
    .sort((a, b) => a.placa.localeCompare(b.placa));
}
