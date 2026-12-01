import Link from "next/link";
import { CalendarClock, CarFront, CheckCircle2, ClipboardCheck, LogIn, LogOut, ReceiptText, Sparkles, Wallet } from "lucide-react";
import { exigirTela } from "@/lib/acesso";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataSP, formatarDinheiro, inicioDoDiaISO } from "@/lib/datas";
import { mesAtual, nomeDoMes, oficinaPagaNoMes, totalDoMes } from "@/lib/financeiro";
import type { Tela } from "@/lib/telas";
import { lerConfig } from "@/lib/config";

const DIA = 86_400_000;

type Retirada = {
  id: string;
  hora: string | null;
  retira: string | null;
  preparo: boolean;
  preparo_feito_em: string | null;
  situacao: "agendado" | "nao_retirado" | "retirado" | "cancelado";
  estadias: { veiculos: { placa: string } | null } | null;
};

const SITUACAO_RETIRADA: Record<Retirada["situacao"], { texto: string; cor: string }> = {
  agendado: { texto: "Aguardando", cor: "bg-yellow-500/15 text-yellow-400" },
  nao_retirado: { texto: "Não retirou", cor: "bg-red-500/15 text-red-400" },
  retirado: { texto: "Retirado", cor: "bg-green-500/15 text-green-400" },
  cancelado: { texto: "Cancelado", cor: "bg-painel-2 text-suave" },
};

export default async function Dashboard() {
  const acesso = await exigirTela("dashboard");
  const tem = (...telas: Tela[]) => telas.some((t) => acesso.telas.includes(t));
  const supabase = await criarClienteServidor();

  const hoje = dataSP();
  const inicioHoje = inicioDoDiaISO();
  // Entrou até o dia (hoje − X) → mais de X dias no pátio (contando entrada e hoje).
  const { alertaDias } = await lerConfig();
  const limite30 = new Date(Date.parse(inicioHoje) - (alertaDias - 1) * DIA).toISOString();
  const mes = mesAtual();

  const contar = (tabela: string) => supabase.from(tabela).select("id", { count: "exact", head: true });
  const verPatio = tem("veiculos", "entradas");
  const verOrcamentos = tem("orcamentos", "oficina");

  const [
    patio0km,
    patioSemi,
    patio30,
    entradasHoje,
    saidasHoje,
    aguardando,
    retiradas,
    orcAbertos,
    orcOficina,
    orcConcluidos,
    resumo,
    oficina,
  ] = await Promise.all([
    verPatio ? contar("estadias").eq("situacao", "no_patio").eq("categoria", "0KM") : null,
    verPatio ? contar("estadias").eq("situacao", "no_patio").eq("categoria", "SEMINOVO") : null,
    verPatio ? contar("estadias").eq("situacao", "no_patio").lt("entrada_em", limite30) : null,
    verPatio ? contar("estadias").gte("entrada_em", inicioHoje).neq("situacao", "cancelada") : null,
    verPatio ? contar("estadias").eq("situacao", "saiu").gte("saida_em", inicioHoje) : null,
    tem("aprovacao") ? contar("estadias").eq("situacao", "aguardando_aprovacao") : null,
    tem("programacoes")
      ? supabase
          .from("agendamentos")
          .select("id, hora, retira, preparo, preparo_feito_em, situacao, estadias(veiculos(placa))")
          .eq("data", hoje)
          .neq("situacao", "cancelado")
          .order("hora", { nullsFirst: false })
      : null,
    verOrcamentos ? contar("orcamentos").in("situacao", ["aberto", "enviado"]) : null,
    verOrcamentos ? contar("orcamentos").in("situacao", ["aprovado", "em_servico"]) : null,
    verOrcamentos ? contar("orcamentos").eq("situacao", "concluido") : null,
    acesso.verValores ? totalDoMes(mes) : null,
    acesso.verValores ? oficinaPagaNoMes(mes) : null,
  ]);

  const n = (r: { count: number | null } | null) => r?.count ?? 0;
  const listaRetiradas = (retiradas?.data ?? []) as unknown as Retirada[];
  const faltam = listaRetiradas.filter((r) => r.situacao === "agendado").length;
  const saiuHoje = listaRetiradas.filter((r) => r.situacao === "retirado").length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Olá{acesso.nome && !acesso.nome.includes("@") ? `, ${acesso.nome}` : ""}!</h2>
        <p className="text-sm text-suave">Resumo do pátio hoje, {hoje.split("-").reverse().join("/")}.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {verPatio && (
          <Cartao
            href={tem("veiculos") ? "/veiculos" : undefined}
            icone={<CarFront size={18} />}
            rotulo="Carros no pátio"
            valor={n(patio0km) + n(patioSemi)}
            detalhe={`${n(patio0km)} 0 KM · ${n(patioSemi)} seminovos`}
            alerta={n(patio30) > 0 ? `${n(patio30)} há mais de ${alertaDias} dias` : undefined}
            destaque
          />
        )}
        {verPatio && (
          <Cartao href={tem("entradas") ? "/entradas" : undefined} icone={<LogIn size={18} />} rotulo="Entradas hoje" valor={n(entradasHoje)} />
        )}
        {verPatio && <Cartao icone={<LogOut size={18} />} rotulo="Saídas hoje" valor={n(saidasHoje)} />}
        {tem("aprovacao") && (
          <Cartao
            href="/aprovacao"
            icone={<ClipboardCheck size={18} />}
            rotulo="Aguardando aprovação"
            valor={n(aguardando)}
            alerta={n(aguardando) > 0 ? "precisa aprovar" : undefined}
          />
        )}
        {tem("programacoes") && (
          <Cartao
            href="/programacoes"
            icone={<CalendarClock size={18} />}
            rotulo="Retiradas programadas hoje"
            valor={listaRetiradas.length}
            detalhe={`${saiuHoje} já saíram · ${faltam} faltam`}
          />
        )}
        {verOrcamentos && (
          <Cartao
            href={tem("orcamentos") ? "/orcamentos" : "/oficina"}
            icone={<ReceiptText size={18} />}
            rotulo="Orçamentos abertos"
            valor={n(orcAbertos)}
            detalhe="abertos ou enviados, aguardando aprovação"
          />
        )}
        {verOrcamentos && (
          <Cartao
            href={tem("oficina") ? "/oficina" : "/orcamentos"}
            icone={<Sparkles size={18} />}
            rotulo="Em oficina"
            valor={n(orcOficina)}
            detalhe={`pendentes ou em serviço · ${n(orcConcluidos)} finalizado(s) aguardando pagamento`}
          />
        )}
      </div>

      {resumo && oficina && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-suave">
            Valores de <span className="capitalize">{nomeDoMes(mes)}</span>
          </h3>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Cartao
              href={tem("financeiro") ? "/financeiro" : undefined}
              icone={<Wallet size={18} />}
              rotulo="Diárias e serviços até hoje"
              texto={formatarDinheiro(resumo.total)}
              detalhe={`${resumo.veiculos} veículo(s) · 0 KM + Seminovos · prévia`}
              destaque
            />
            <Cartao
              href={tem("financeiro") ? "/financeiro" : undefined}
              icone={<CheckCircle2 size={18} />}
              rotulo="Oficina paga no mês"
              texto={formatarDinheiro(oficina.total)}
              detalhe={`${oficina.quantidade} orçamento(s)`}
            />
          </div>
        </div>
      )}

      {tem("programacoes") && (
        <div className="rounded-2xl border border-borda bg-painel">
          <div className="flex items-center justify-between border-b border-borda px-4 py-3">
            <h3 className="font-semibold">Retiradas de hoje</h3>
            <Link href="/programacoes" className="text-sm text-marca hover:underline">
              Abrir agenda
            </Link>
          </div>
          {listaRetiradas.length === 0 ? (
            <p className="p-4 text-sm text-suave">Nenhuma retirada programada para hoje.</p>
          ) : (
            <ul className="divide-y divide-borda">
              {listaRetiradas.map((r) => {
                const placa = r.estadias?.veiculos?.placa ?? "";
                const s = SITUACAO_RETIRADA[r.situacao];
                return (
                  <li key={r.id}>
                    <Link href={`/veiculos/${placa}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-painel-2">
                      <span className="w-12 text-sm text-suave">{r.hora ? r.hora.slice(0, 5) : "--:--"}</span>
                      <span className="font-bold tracking-wider">{placa}</span>
                      {r.retira && <span className="text-sm text-suave">{r.retira}</span>}
                      {r.preparo && !r.preparo_feito_em && r.situacao === "agendado" && (
                        <span className="rounded-full bg-marca/15 px-2 py-0.5 text-xs text-marca">preparo pendente</span>
                      )}
                      <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-medium ${s.cor}`}>{s.texto}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function Cartao({
  href,
  icone,
  rotulo,
  valor,
  texto,
  detalhe,
  alerta,
  destaque,
}: {
  href?: string;
  icone: React.ReactNode;
  rotulo: string;
  valor?: number;
  texto?: string;
  detalhe?: string;
  alerta?: string;
  destaque?: boolean;
}) {
  const conteudo = (
    <>
      <div className="flex items-center gap-2 text-xs text-suave">
        {icone}
        {rotulo}
      </div>
      <p className={`mt-1 text-2xl font-bold ${destaque ? "text-marca" : ""}`}>{texto ?? valor}</p>
      {detalhe && <p className="text-xs text-suave">{detalhe}</p>}
      {alerta && <p className="mt-1 text-xs font-medium text-yellow-400">{alerta}</p>}
    </>
  );
  const classe = "block rounded-2xl border border-borda bg-painel p-4";
  return href ? (
    <Link href={href} className={`${classe} transition-colors hover:border-marca`}>
      {conteudo}
    </Link>
  ) : (
    <div className={classe}>{conteudo}</div>
  );
}
