import Link from "next/link";
import { FiltroPlaca } from "../filtro-placa";
import { FileSpreadsheet } from "lucide-react";
import { exigirTela } from "@/lib/acesso";
import { formatarDinheiro } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { TIPOS, gerarRelatorio, lerFiltro, semValores, type Celula, type Coluna, type Filtro } from "@/lib/relatorios";

const filtroParaURL = (f: Filtro) =>
  new URLSearchParams(
    f.tipo === "patio" ? { r: f.tipo, data: f.data } : f.tipo === "oficina" ? { r: f.tipo, mes: f.mes } : { r: f.tipo, de: f.de, ate: f.ate },
  ).toString();

export default async function Relatorios({ searchParams }: PageProps<"/relatorios">) {
  const acesso = await exigirTela("relatorios");
  const filtro = lerFiltro(await searchParams);
  const completo = await gerarRelatorio(filtro);
  const rel = acesso.verValores ? completo : semValores(completo);
  const colPlaca = rel.colunas.findIndex((c) => c.tipo === "placa");

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap gap-2">
        {TIPOS.map((t) => (
          <Link
            key={t.chave}
            href={`/relatorios?r=${t.chave}`}
            className={`rounded-xl border px-3 py-2 text-sm font-medium ${
              t.chave === filtro.tipo ? "border-marca bg-marca/15 text-marca" : "border-borda bg-painel hover:border-marca"
            }`}
          >
            {t.nome}
          </Link>
        ))}
      </nav>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border border-borda bg-painel p-4">
        <input type="hidden" name="r" value={filtro.tipo} />
        {filtro.tipo === "patio" ? (
          <Campo rotulo="Data" nome="data" valor={filtro.data} />
        ) : filtro.tipo === "oficina" ? (
          <Campo rotulo="Mês" nome="mes" valor={filtro.mes} tipo="month" />
        ) : (
          <>
            <Campo rotulo="De" nome="de" valor={filtro.de} />
            <Campo rotulo="Até" nome="ate" valor={filtro.ate} />
          </>
        )}
        <button className="rounded-xl bg-marca px-4 py-2 text-sm font-semibold text-black hover:opacity-90">Ver</button>
        <a
          href={`/relatorios/excel?${filtroParaURL(filtro)}`}
          className="ml-auto inline-flex items-center gap-2 rounded-xl border border-borda px-4 py-2 text-sm font-medium hover:border-marca"
        >
          <FileSpreadsheet size={16} /> Baixar Excel
        </a>
      </form>

      {filtro.erro && (
        <p className="rounded-xl border border-yellow-500/40 bg-yellow-500/10 p-3 text-sm text-yellow-400">{filtro.erro}</p>
      )}

      <div>
        <h2 className="text-lg font-semibold">{rel.titulo}</h2>
        <p className="text-sm text-suave">{rel.filtro}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {rel.resumo.map((r) => (
          <div key={r.rotulo} className="rounded-2xl border border-borda bg-painel p-4">
            <p className="text-xs text-suave">{r.rotulo}</p>
            <p className="mt-1 text-lg font-bold">{r.valor}</p>
            {r.dinheiro && <p className="text-sm text-marca">{r.dinheiro}</p>}
          </div>
        ))}
      </div>

      {rel.linhas.length === 0 ? (
        <p className="rounded-2xl border border-borda bg-painel p-6 text-sm text-suave">Nada encontrado para esse filtro.</p>
      ) : (
        <>
        {colPlaca >= 0 && <FiltroPlaca alvo="tabela-relatorio" total={rel.linhas.length} />}
        <div className="overflow-x-auto rounded-2xl border border-borda bg-painel">
          <table id="tabela-relatorio" className="w-full min-w-[760px] text-sm">
            <thead className="bg-painel-2 text-left text-xs text-suave">
              <tr>
                {rel.colunas.map((c) => (
                  <th key={c.titulo} className={`whitespace-nowrap px-3 py-2 font-medium ${alinhar(c)}`}>
                    {c.titulo}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-borda">
              {rel.linhas.map((linha, i) => (
                <tr key={i} className="align-top hover:bg-painel-2" data-placa={colPlaca >= 0 ? String(linha[colPlaca] ?? "") : undefined}>
                  {linha.map((v, j) => (
                    <td key={j} className={`px-3 py-2 ${alinhar(rel.colunas[j])} ${rel.colunas[j].largura >= 30 ? "min-w-56 text-suave" : "whitespace-nowrap"}`}>
                      <Valor coluna={rel.colunas[j]} valor={v} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
      <p className="text-xs text-suave">{rel.linhas.length} linha(s).</p>
    </div>
  );
}

const alinhar = (c: Coluna) => (c.tipo === "numero" || c.tipo === "dinheiro" ? "text-right" : "");

function Valor({ coluna, valor }: { coluna: Coluna; valor: Celula }) {
  if (valor === null || valor === "") return <span className="text-suave">—</span>;
  if (coluna.tipo === "placa") {
    return (
      <Link href={`/veiculos/${valor}`} className="font-bold tracking-wider hover:text-marca">
        {formatarPlaca(String(valor))}
      </Link>
    );
  }
  if (coluna.tipo === "dinheiro") return <>{formatarDinheiro(Number(valor))}</>;
  return <>{valor}</>;
}

function Campo({ rotulo, nome, valor, tipo = "date" }: { rotulo: string; nome: string; valor: string; tipo?: "date" | "month" }) {
  return (
    <label className="text-sm">
      <span className="mb-1 block text-xs text-suave">{rotulo}</span>
      <input
        type={tipo}
        name={nome}
        defaultValue={valor}
        className="rounded-xl border border-borda bg-painel-2 px-3 py-2 [color-scheme:dark]"
      />
    </label>
  );
}
