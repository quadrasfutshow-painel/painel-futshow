"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { dataSP, formatarDinheiro } from "@/lib/datas";
import { formatarPlaca } from "@/lib/placa";
import { lerValor, valorParaCampo } from "@/lib/valores";
import { salvarOrcamento } from "./actions";

export type VeiculoNoPatio = { estadiaId: string; placa: string };

type Linha = { chave: string; quantidade: string; descricao: string; valor: string };

export type OrcamentoInicial = {
  id: string;
  estadiaId: string;
  modelo: string;
  data: string;
  observacoes: string;
  itens: { quantidade: number; descricao: string; valor_unitario: number }[];
};

const novaLinha = (): Linha => ({ chave: crypto.randomUUID(), quantidade: "1", descricao: "", valor: "" });

export function FormOrcamento({
  veiculos,
  inicial,
  estadiaInicial,
}: {
  veiculos: VeiculoNoPatio[];
  inicial?: OrcamentoInicial; // edição
  estadiaInicial?: string; // novo, com a placa já escolhida
}) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [estadiaId, setEstadiaId] = useState(inicial?.estadiaId ?? estadiaInicial ?? "");
  const [modelo, setModelo] = useState(inicial?.modelo ?? "");
  const [data, setData] = useState(inicial?.data ?? dataSP());
  const [observacoes, setObservacoes] = useState(inicial?.observacoes ?? "");
  const [linhas, setLinhas] = useState<Linha[]>(
    inicial?.itens.length
      ? inicial.itens.map((i) => ({
          chave: crypto.randomUUID(),
          quantidade: String(i.quantidade).replace(".", ","),
          descricao: i.descricao,
          valor: valorParaCampo(i.valor_unitario),
        }))
      : [novaLinha()],
  );
  const [erro, setErro] = useState("");
  const [focoChave, setFocoChave] = useState<string | null>(null);

  // Nova linha já com o cursor na descrição.
  function adicionarLinha() {
    const linha = novaLinha();
    setFocoChave(linha.chave);
    setLinhas((ls) => [...ls, linha]);
  }

  const totalLinha = (l: Linha) => {
    const q = lerValor(l.quantidade);
    const v = lerValor(l.valor);
    return Number.isFinite(q) && Number.isFinite(v) ? q * v : 0;
  };
  const total = linhas.reduce((s, l) => s + totalLinha(l), 0);

  const mudar = (chave: string, campo: keyof Linha, valor: string) =>
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, [campo]: valor } : l)));

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (!estadiaId) return setErro("Escolha o veículo.");

    const preenchidas = linhas.filter((l) => l.descricao.trim() || l.valor.trim());
    if (preenchidas.length === 0) return setErro("Adicione pelo menos um serviço.");
    const itens: { quantidade: number; descricao: string; valor_unitario: number }[] = [];
    for (const [n, l] of preenchidas.entries()) {
      const quantidade = lerValor(l.quantidade);
      const valor = lerValor(l.valor);
      if (!l.descricao.trim()) return setErro(`Linha ${n + 1}: descreva o serviço.`);
      if (!Number.isFinite(quantidade) || quantidade <= 0) return setErro(`Linha ${n + 1}: quantidade inválida.`);
      if (!Number.isFinite(valor)) return setErro(`Linha ${n + 1}: valor inválido (ex.: 150,00).`);
      itens.push({ quantidade, descricao: l.descricao, valor_unitario: valor });
    }

    iniciar(async () => {
      const r = await salvarOrcamento({ id: inicial?.id, estadiaId, modelo, data, observacoes, itens });
      if (!r.ok) return setErro(r.erro);
      router.push(`/orcamentos/${r.dados.id}`);
      router.refresh();
    });
  }

  const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2.5 outline-none focus:border-marca";

  return (
    <form onSubmit={salvar} className="space-y-5">
      <div className="grid gap-4 rounded-2xl border border-borda bg-painel p-4 sm:grid-cols-3 sm:p-5">
        <div>
          <label htmlFor="veiculo" className="mb-1 block text-sm text-suave">
            Veículo (no pátio) *
          </label>
          <select
            id="veiculo"
            value={estadiaId}
            onChange={(e) => setEstadiaId(e.target.value)}
            disabled={Boolean(inicial)}
            className={`${campo} font-bold tracking-wider disabled:opacity-70`}
          >
            <option value="">Escolha a placa</option>
            {veiculos.map((v) => (
              <option key={v.estadiaId} value={v.estadiaId}>
                {formatarPlaca(v.placa)}
              </option>
            ))}
          </select>
          {veiculos.length === 0 && !inicial && (
            <p className="mt-1 text-xs text-perigo">Nenhum veículo aprovado no pátio.</p>
          )}
        </div>
        <div>
          <label htmlFor="modelo" className="mb-1 block text-sm text-suave">
            Modelo
          </label>
          <input
            id="modelo"
            value={modelo}
            onChange={(e) => setModelo(e.target.value)}
            placeholder="Ex.: FASTBACK"
            className={`${campo} uppercase`}
          />
        </div>
        <div>
          <label htmlFor="data" className="mb-1 block text-sm text-suave">
            Data *
          </label>
          <input
            id="data"
            type="date"
            value={data}
            max={dataSP()}
            onChange={(e) => setData(e.target.value)}
            className={campo}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-borda bg-painel p-4 sm:p-5">
        <h2 className="mb-3 font-semibold">Serviços</h2>

        {/* Cabeçalho (só no computador) */}
        <div className="mb-2 hidden grid-cols-[4.5rem_1fr_9rem_8rem_2.5rem] gap-2 px-1 text-xs text-suave sm:grid">
          <span>Qtd.</span>
          <span>Descrição</span>
          <span>Valor unitário</span>
          <span className="text-right">Total</span>
          <span />
        </div>

        <ul className="space-y-3 sm:space-y-2">
          {linhas.map((l, n) => (
            <li
              key={l.chave}
              className="grid grid-cols-[4.5rem_1fr_2.5rem] gap-2 rounded-xl border border-borda p-2 sm:grid-cols-[4.5rem_1fr_9rem_8rem_2.5rem] sm:border-0 sm:p-0"
            >
              <input
                aria-label={`Quantidade da linha ${n + 1}`}
                inputMode="decimal"
                value={l.quantidade}
                onChange={(e) => mudar(l.chave, "quantidade", e.target.value.replace(/[^0-9,.]/g, ""))}
                className={`${campo} text-center`}
              />
              <input
                aria-label={`Descrição da linha ${n + 1}`}
                value={l.descricao}
                autoFocus={l.chave === focoChave}
                onChange={(e) => mudar(l.chave, "descricao", e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                placeholder="Ex.: POLIMENTO"
                className={`${campo} uppercase`}
              />
              <div className="col-span-2 flex items-center rounded-lg border border-borda bg-fundo focus-within:border-marca sm:col-span-1">
                <span className="pl-3 text-sm text-suave">R$</span>
                <input
                  aria-label={`Valor unitário da linha ${n + 1}`}
                  inputMode="decimal"
                  value={l.valor}
                  onChange={(e) => mudar(l.chave, "valor", e.target.value.replace(/[^0-9,.]/g, ""))}
                  onKeyDown={(e) => {
                    // Enter no valor: abre uma nova linha (em vez de salvar o orçamento sem querer).
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (n === linhas.length - 1) adicionarLinha();
                    }
                  }}
                  placeholder="0,00"
                  className="w-full bg-transparent px-2 py-2.5 outline-none"
                />
              </div>
              <span className="col-span-2 self-center text-right text-sm font-semibold sm:col-span-1">
                <span className="text-suave sm:hidden">Total da linha: </span>
                {formatarDinheiro(totalLinha(l))}
              </span>
              {/* Lixeira por último: o Tab vai da descrição direto para o valor. */}
              <button
                type="button"
                aria-label={`Remover linha ${n + 1}`}
                onClick={() => setLinhas((ls) => (ls.length > 1 ? ls.filter((x) => x.chave !== l.chave) : [novaLinha()]))}
                className="col-start-3 row-span-2 row-start-1 flex items-center justify-center rounded-lg text-suave hover:text-perigo sm:col-start-auto sm:row-span-1 sm:row-start-auto"
              >
                <Trash2 size={18} />
              </button>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={adicionarLinha}
          className="mt-3 inline-flex items-center gap-2 rounded-lg border border-borda px-3 py-2 text-sm hover:border-marca"
        >
          <Plus size={16} /> Adicionar linha
        </button>

        <div className="mt-4 flex items-center justify-between rounded-xl bg-fundo px-4 py-3">
          <span className="font-semibold">TOTAL GERAL</span>
          <span className="text-xl font-bold text-marca">{formatarDinheiro(total)}</span>
        </div>
      </div>

      <div>
        <label htmlFor="obs" className="mb-1 block text-sm text-suave">
          Observações
        </label>
        <textarea
          id="obs"
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          rows={2}
          className={campo}
        />
      </div>

      {erro && (
        <p role="alert" className="rounded-lg border border-perigo/40 bg-perigo/10 p-3 text-sm text-perigo">
          {erro}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={enviando}
          className="flex-1 rounded-lg bg-marca py-3 font-semibold text-black hover:bg-marca-forte disabled:opacity-60 sm:flex-none sm:px-8"
        >
          {enviando ? "Salvando..." : "Salvar orçamento"}
        </button>
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded-lg border border-borda px-4 text-sm text-suave hover:text-texto"
        >
          Voltar
        </button>
      </div>
    </form>
  );
}
