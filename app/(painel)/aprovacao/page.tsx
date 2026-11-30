import { exigirTela } from "@/lib/acesso";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { EstadiaComVeiculo, Tarifa } from "@/lib/tipos";
import { diariaSugerida, lerConfig } from "@/lib/config";
import { PainelAprovacao, type Pendente } from "./painel-aprovacao";

export default async function Aprovacao() {
  const acesso = await exigirTela("aprovacao");
  void acesso;
  const supabase = await criarClienteServidor();

  const [{ data: estadias }, { data: tarifas }] = await Promise.all([
    supabase
      .from("estadias")
      .select("id, categoria, entrada_em, avaria, avaria_descricao, observacoes, situacao, veiculos(placa), estadia_fotos(caminho)")
      .eq("situacao", "aguardando_aprovacao")
      .order("entrada_em", { ascending: true }),
    supabase.from("tarifas").select("id, nome, valor").eq("ativo", true).order("valor"),
  ]);

  const lista = (estadias ?? []) as unknown as EstadiaComVeiculo[];
  const config = await lerConfig();

  // Links temporários (1 hora) para ver as fotos privadas de avaria.
  const caminhos = lista.flatMap((e) => e.estadia_fotos.map((f) => f.caminho));
  const urls = new Map<string, string>();
  if (caminhos.length > 0) {
    const { data } = await supabase.storage.from("avarias").createSignedUrls(caminhos, 3600);
    data?.forEach((d) => d.path && d.signedUrl && urls.set(d.path, d.signedUrl));
  }

  const pendentes: Pendente[] = lista.map((e) => ({
    id: e.id,
    placa: e.veiculos?.placa ?? "",
    categoria: e.categoria,
    entradaEm: e.entrada_em,
    avaria: e.avaria,
    avariaDescricao: e.avaria_descricao,
    observacoes: e.observacoes,
    fotos: e.estadia_fotos.map((f) => urls.get(f.caminho)).filter((u): u is string => Boolean(u)),
  }));

  return (
    <PainelAprovacao
      pendentes={pendentes}
      tarifas={((tarifas ?? []) as Tarifa[]).map((t) => ({ ...t, valor: Number(t.valor) }))}
      sugeridas={{ "0KM": diariaSugerida(config, "0KM"), SEMINOVO: diariaSugerida(config, "SEMINOVO") }}
    />
  );
}
