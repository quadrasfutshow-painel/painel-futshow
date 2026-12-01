"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { dataSP, formatarDinheiro } from "@/lib/datas";

import { lerValor, valorParaCampo } from "@/lib/valores";
import { formatarPlaca, normalizarPlaca, placaValida } from "@/lib/placa";
import { CLIENTES_ORCAMENTO, NOME_CLIENTE, type ClienteOrcamento } from "@/lib/tipos";
import { salvarOrcamento } from "./actions";

// Cada linha = um serviço com o seu valor (como na planilha: "UNIDADES" é só o número do item).
type Linha = { chave: string; descricao: string; valor: string };

export type OrcamentoInicial = {
  id: string;
  cliente: ClienteOrcamento;
  placa: string;
  os: string;
  notaFiscal: string;
  aposDia25: boolean;
  modelo: string;
  data: string;
  observacoes: string;
  itens: { quantidade: number; descricao: string; valor_unitario: number }[];
};

const novaLinha = (): Linha => ({ chave: crypto.randomUUID(), descricao: "", valor: "" });

export function FormOrcamento({
  placasNoPatio,
  inicial,
  placaInicial,
}: {
  placasNoPatio: string[]; // só para avisar se o carro está ou não no pátio
  inicial?: OrcamentoInicial; // edição
  placaInicial?: string; // novo, vindo da ficha do veículo
}) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [cliente, setCliente] = useState<ClienteOrcamento | "">(inicial?.cliente ?? "");
  const [placa, setPlaca] = useState(formatarPlaca(inicial?.placa ?? placaInicial ?? ""));
  const [os, setOs] = useState(inicial?.os ?? "");
  const [notaFiscal, setNotaFiscal] = useState(inicial?.notaFiscal ?? "");
  const [aposDia25, setAposDia25] = useState(inicial?.aposDia25 ?? false);
  const [modelo, setModelo] = useState(inicial?.modelo ?? "");
  const [data, setData] = useState(inicial?.data ?? dataSP());
  const [observacoes, setObservacoes] = useState(inicial?.observacoes ?? "");
  const [linhas, setLinhas] = useState<Linha[]>(
    inicial?.itens.length
      ? inicial.itens.map((i) => ({
          chave: crypto.randomUUID(),
          descricao: i.descricao,
          valor: valorParaCampo(i.quantidade * i.valor_unitario),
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

  const valorLinha = (l: Linha) => {
    const v = lerValor(l.valor);
    return Number.isFinite(v) ? v : 0;
  };
  const total = linhas.reduce((s, l) => s + valorLinha(l), 0);

  const mudar = (chave: string, campo: keyof Linha, valor: string) =>
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, [campo]: valor } : l)));

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (!cliente) return setErro("Escolha o cliente.");
    if (!placaValida(placa)) return setErro("Digite a placa (ex.: ABC1D23).");

    const preenchidas = linhas.filter((l) => l.descricao.trim() || l.valor.trim());
    if (preenchidas.length === 0) return setErro("Adicione pelo menos um serviço.");
    const itens: { quantidade: number; descricao: string; valor_unitario: number }[] = [];
    for (const [n, l] of preenchidas.entries()) {
      // Valor em branco = R$ 0,00 (ex.: "precisa analisar"); texto inválido é recusado.
      const valor = l.valor.trim() ? lerValor(l.valor) : 0;
      if (!l.descricao.trim()) return setErro(`Item ${n + 1}: descreva o serviço.`);
      if (!Number.isFinite(valor)) return setErro(`Item ${n + 1}: valor inválido (ex.: 150,00).`);
      itens.push({ quantidade: 1, descricao: l.descricao, valor_unitario: valor });
    }

    iniciar(async () => {
      const r = await salvarOrcamento({
        id: inicial?.id,
        cliente,
        placa,
        modelo,
        data,
        os,
        notaFiscal,
        aposDia25,
        observacoes,
        itens,
      });
      if (!r.ok) return setErro(r.erro);
      router.push(`/orcamentos/${r.dados.id}`);
      router.refresh();
    });
  }

  const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2.5 outline-none focus:border-marca";

  return (
    <form onSubmit={salvar} className="space-y-5">
      <div className="grid gap-4 rounded-2xl border border-borda bg-painel p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
        <div>
          <label htmlFor="cliente" className="mb-1 block text-sm text-suave">
            Cliente *
          </label>
          <select
            id="cliente"
            value={cliente}
            onChange={(e) => setCliente(e.target.value as ClienteOrcamento)}
            className={campo}
          >
            <option value="">Escolha...</option>
            {CLIENTES_ORCAMENTO.map((c) => (
              <option key={c} value={c}>
                {NOME_CLIENTE[c]}
              </option>
            ))}
          </select>
          {cliente === "STELLANTIS_TICKET" && (
            <p className="mt-1 text-xs text-suave">Aprovação pelo portal Ticket. Sempre entra no relatório da oficina.</p>
          )}
        </div>
        <div>
          <label htmlFor="placa" className="mb-1 block text-sm text-suave">
            Placa *
          </label>
          <input
            id="placa"
            value={placa}
            onChange={(e) => setPlaca(e.target.value.toUpperCase())}
            placeholder="Digite a placa"
            autoComplete="off"
            maxLength={8}
            className={`${campo} font-bold uppercase tracking-wider`}
          />
          {placaValida(placa) &&
            (placasNoPatio.includes(normalizarPlaca(placa)) ? (
              <p className="mt-1 text-xs text-green-400">Carro no pátio.</p>
            ) : (
              <p className="mt-1 text-xs text-suave">Carro fora do pátio.</p>
            ))}
        </div>
        <div>
          <label htmlFor="data" className="mb-1 block text-sm text-suave">
            Entrada (data do orçamento) *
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
          <label htmlFor="os" className="mb-1 block text-sm text-suave">
            OS (ordem de serviço)
          </label>
          <input
            id="os"
            value={os}
            onChange={(e) => setOs(e.target.value)}
            placeholder="Ex.: 62078385"
            className={`${campo} uppercase`}
          />
        </div>
        <div>
          <label htmlFor="nf" className="mb-1 block text-sm text-suave">
            Pedido / Nota fiscal
          </label>
          <input
            id="nf"
            value={notaFiscal}
            onChange={(e) => setNotaFiscal(e.target.value)}
            placeholder="Ex.: NF 5731"
            className={`${campo} uppercase`}
          />
        </div>
        <label className="flex items-center gap-2 self-end pb-2.5 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={aposDia25}
            onChange={(e) => setAposDia25(e.target.checked)}
            className="h-4 w-4 accent-marca"
          />
          Nota após dia 25 (lança no mês seguinte)
        </label>
      </div>

      <div className="rounded-2xl border border-borda bg-painel p-4 sm:p-5">
        <h2 className="mb-3 font-semibold">Serviços</h2>

        {/* Cabeçalho (só no computador) */}
        <div className="mb-2 hidden grid-cols-[2.5rem_1fr_10rem_2.5rem] gap-2 px-1 text-xs text-suave sm:grid">
          <span className="text-center">Item</span>
          <span>Descrição / serviço executado</span>
          <span>Valor</span>
          <span />
        </div>

        <ul className="space-y-3 sm:space-y-2">
          {linhas.map((l, n) => (
            <li
              key={l.chave}
              className="grid grid-cols-[2.5rem_1fr_2.5rem] gap-2 rounded-xl border border-borda p-2 sm:grid-cols-[2.5rem_1fr_10rem_2.5rem] sm:border-0 sm:p-0"
            >
              <span className="self-center text-center font-semibold text-suave">{n + 1}</span>
              <input
                aria-label={`Descrição do item ${n + 1}`}
                value={l.descricao}
                autoFocus={l.chave === focoChave}
                onChange={(e) => mudar(l.chave, "descricao", e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                placeholder="Ex.: POLIMENTO"
                className={`${campo} uppercase`}
              />
              <div className="col-start-2 flex items-center rounded-lg border border-borda bg-fundo focus-within:border-marca sm:col-start-auto">
                <span className="pl-3 text-sm text-suave">R$</span>
                <input
                  aria-label={`Valor do item ${n + 1}`}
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
              {/* Lixeira por último: o Tab vai da descrição direto para o valor. */}
              <button
                type="button"
                aria-label={`Remover item ${n + 1}`}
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
