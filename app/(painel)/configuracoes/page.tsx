import Link from "next/link";
import { DatabaseBackup, FileText, History, SlidersHorizontal } from "lucide-react";
import { exigirTela } from "@/lib/acesso";
import { lerConfig } from "@/lib/config";
import { criarClienteServidor } from "@/lib/supabase/server";
import { lerHistorico } from "@/lib/historico";
import { dataSP, formatarDataHora } from "@/lib/datas";
import { formatarPlaca, normalizarPlaca } from "@/lib/placa";
import { BotaoBackup } from "./botao-backup";
import { FormRegras } from "./form-regras";
import { CodigosServico, FormFiscal } from "./form-fiscal";
import { lerFiscal, listarCodigos } from "@/lib/fiscal-servidor";
import { situacaoCertificado } from "@/lib/nfse-servidor";
import { AvisoCertificado } from "../situacao-certificado";

const diaValido = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const somarDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export default async function Configuracoes({ searchParams }: PageProps<"/configuracoes">) {
  const acesso = await exigirTela("configuracoes");
  const [config, fiscal, codigos] = await Promise.all([lerConfig(), lerFiscal(), listarCodigos()]);

  const supabase = await criarClienteServidor();
  const { data: backup } = await supabase.from("configuracoes").select("valor").eq("chave", "ultimo_backup").maybeSingle();

  const p = await searchParams;
  const hoje = dataSP();
  let de = diaValido(p.de) ? p.de : somarDias(hoje, -6);
  let ate = diaValido(p.ate) ? p.ate : hoje;
  if (de > ate) [de, ate] = [ate, de];
  const placa = typeof p.placa === "string" ? normalizarPlaca(p.placa) : "";
  const historico = acesso.admin ? await lerHistorico(de, ate, placa) : null;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-borda bg-painel p-5">
        <h2 className="mb-4 flex items-center gap-2 font-semibold">
          <SlidersHorizontal size={18} className="text-marca" /> Regras
        </h2>
        <FormRegras atual={config} />
      </section>

      <section className="space-y-5 rounded-2xl border border-borda bg-painel p-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <FileText size={18} className="text-marca" /> Nota fiscal de serviço (Nota Paulistana)
        </h2>
        {acesso.admin && <AvisoCertificado c={situacaoCertificado()} />}
        <FormFiscal atual={fiscal} />
        <div>
          <h3 className="mb-2 text-sm font-semibold">Códigos de serviço</h3>
          <CodigosServico codigos={codigos} />
        </div>
      </section>

      {acesso.admin && (
        <section className="rounded-2xl border border-borda bg-painel p-5">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <DatabaseBackup size={18} className="text-marca" /> Backup dos dados
          </h2>
          <BotaoBackup ultimo={typeof backup?.valor === "string" ? backup.valor : null} />
        </section>
      )}

      {historico && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 font-semibold">
            <History size={18} className="text-marca" /> Histórico de alterações
          </h2>

          <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border border-borda bg-painel p-4">
            <Campo rotulo="De" nome="de" tipo="date" valor={de} />
            <Campo rotulo="Até" nome="ate" tipo="date" valor={ate} />
            <Campo rotulo="Placa (opcional)" nome="placa" tipo="text" valor={placa} />
            <button className="rounded-xl bg-marca px-4 py-2 text-sm font-semibold text-black hover:opacity-90">Ver</button>
          </form>

          {historico.itens.length === 0 ? (
            <p className="rounded-2xl border border-borda bg-painel p-6 text-sm text-suave">Nenhuma alteração nesse período.</p>
          ) : (
            <ul className="divide-y divide-borda rounded-2xl border border-borda bg-painel">
              {historico.itens.map((i) => (
                <li key={i.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                  <span className="w-36 shrink-0 text-xs text-suave">{formatarDataHora(i.quando)}</span>
                  <span className="rounded bg-painel-2 px-2 py-0.5 text-xs">{i.area}</span>
                  {i.placa && (
                    <Link href={`/veiculos/${i.placa}`} className="font-bold tracking-wider hover:text-marca">
                      {formatarPlaca(i.placa)}
                    </Link>
                  )}
                  <span className="min-w-0 flex-1">{i.texto}</span>
                  <span className="text-xs text-suave">{i.quem}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-suave">
            {historico.cortado
              ? `Mostrando as ${historico.itens.length} alterações mais recentes. Diminua o período ou filtre por placa para ver o resto.`
              : `${historico.total} alteração(ões).`}
          </p>
        </section>
      )}
    </div>
  );
}

function Campo({ rotulo, nome, tipo, valor }: { rotulo: string; nome: string; tipo: string; valor: string }) {
  return (
    <label className="text-sm">
      <span className="mb-1 block text-xs text-suave">{rotulo}</span>
      <input
        type={tipo}
        name={nome}
        defaultValue={valor}
        placeholder={tipo === "text" ? "ABC1D23" : undefined}
        className={`rounded-xl border border-borda bg-painel-2 px-3 py-2 [color-scheme:dark] ${tipo === "text" ? "w-32 uppercase" : ""}`}
      />
    </label>
  );
}
