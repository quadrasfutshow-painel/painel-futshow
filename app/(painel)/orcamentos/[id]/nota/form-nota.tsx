"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy } from "lucide-react";
import { PESSOA_VAZIA, formatarCep, formatarDocumento, soNumeros, type Pessoa } from "@/lib/fiscal";
import { salvarDadosNota } from "./actions";

const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2 uppercase outline-none focus:border-marca";

type Props = {
  id: string;
  codigos: { codigo: string; descricao: string }[];
  codigoInicial: string;
  tomador: Pessoa | null;
  destinatario: Pessoa | null;
  sugestaoTomador: Pessoa | null; // últimos dados usados para o mesmo cliente
  sugestaoDestinatario: Pessoa | null;
};

const paraTela = (p: Pessoa | null): Pessoa =>
  p ? { ...p, documento: formatarDocumento(p.documento), cep: p.cep ? formatarCep(p.cep) : "" } : { ...PESSOA_VAZIA };

export function FormNota(props: Props) {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [codigo, setCodigo] = useState(props.codigoInicial);
  const [tomador, setTomador] = useState<Pessoa>(paraTela(props.tomador));
  const [comDestinatario, setComDestinatario] = useState(Boolean(props.destinatario));
  const [destinatario, setDestinatario] = useState<Pessoa>(paraTela(props.destinatario));
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    iniciar(async () => {
      const r = await salvarDadosNota(props.id, {
        codigoServico: codigo,
        tomador,
        destinatario: comDestinatario ? destinatario : null,
      });
      setAviso(r.ok ? { ok: true, texto: "Salvo. A prévia abaixo foi atualizada." } : { ok: false, texto: r.erro });
      if (r.ok) router.refresh();
    });
  }

  return (
    <form onSubmit={salvar} className="space-y-4">
      <label className="block text-sm">
        <span className="mb-1 block text-suave">Código do serviço *</span>
        <select value={codigo} onChange={(e) => setCodigo(e.target.value)} className={campo.replace(" uppercase", "")}>
          <option value="">Escolha...</option>
          {props.codigos.map((c) => (
            <option key={c.codigo} value={c.codigo}>
              {c.codigo} · {c.descricao}
            </option>
          ))}
        </select>
        <span className="mt-0.5 block text-xs text-suave">Falta algum código? Cadastre em Configurações → Nota fiscal.</span>
      </label>

      <BlocoPessoa
        titulo="Tomador (quem recebe a nota)"
        valor={tomador}
        mudar={setTomador}
        sugestao={props.sugestaoTomador}
      />

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={comDestinatario}
          onChange={(e) => setComDestinatario(e.target.checked)}
          className="h-4 w-4 accent-marca"
        />
        Destinatário diferente do tomador (sem marcar, a nota repete os dados do tomador)
      </label>
      {comDestinatario && (
        <BlocoPessoa
          titulo="Destinatário"
          valor={destinatario}
          mudar={setDestinatario}
          sugestao={props.sugestaoDestinatario}
        />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={enviando}
          className="rounded-lg bg-marca px-6 py-2.5 font-semibold text-black hover:bg-marca-forte disabled:opacity-60"
        >
          {enviando ? "Salvando..." : "Salvar dados da nota"}
        </button>
        {aviso && (
          <span role="status" className={`text-sm ${aviso.ok ? "text-green-400" : "text-perigo"}`}>
            {aviso.texto}
          </span>
        )}
      </div>
    </form>
  );
}

function BlocoPessoa({
  titulo,
  valor,
  mudar,
  sugestao,
}: {
  titulo: string;
  valor: Pessoa;
  mudar: (p: Pessoa) => void;
  sugestao: Pessoa | null;
}) {
  const [buscando, setBuscando] = useState(false);
  const [erroCep, setErroCep] = useState("");
  // Mudou o CEP, a cidade ou a UF à mão: o código do município deixa de valer.
  const set = (k: keyof Pessoa, v: string) =>
    mudar({ ...valor, ...(["cep", "cidade", "uf"].includes(k) ? { ibge: "" } : {}), [k]: v });

  // Busca o endereço pelo CEP (serviço público ViaCEP). Só envia o CEP.
  async function buscarCep() {
    const cep = soNumeros(valor.cep);
    setErroCep("");
    if (cep.length !== 8) return setErroCep("Digite os 8 números do CEP.");
    setBuscando(true);
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = await r.json();
      if (d.erro) return setErroCep("CEP não encontrado.");
      mudar({
        ...valor,
        cep: formatarCep(cep),
        // CEP geral da cidade ou de empresa vem sem rua: mantém o que já estava digitado.
        logradouro: (d.logradouro || valor.logradouro).toUpperCase(),
        bairro: (d.bairro || valor.bairro).toUpperCase(),
        cidade: (d.localidade ?? "").toUpperCase(),
        uf: (d.uf ?? "").toUpperCase(),
        ibge: d.ibge ?? "",
      });
    } catch {
      setErroCep("Não foi possível buscar o CEP. Preencha à mão.");
    } finally {
      setBuscando(false);
    }
  }

  const C = (k: keyof Pessoa, rotulo: string, classe = "", extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {}) => (
    <label className={`text-sm ${classe}`}>
      <span className="mb-1 block text-suave">{rotulo}</span>
      <input value={valor[k]} onChange={(e) => set(k, e.target.value)} className={campo} {...extra} />
    </label>
  );

  return (
    <fieldset className="space-y-3 rounded-xl border border-borda p-3">
      <legend className="px-1 text-sm font-semibold">{titulo}</legend>
      {sugestao && (
        <button
          type="button"
          onClick={() => mudar(paraTela(sugestao))}
          className="rounded-lg border border-borda px-3 py-1.5 text-xs text-suave hover:border-marca hover:text-texto"
        >
          Usar os últimos dados deste cliente ({sugestao.razao || formatarDocumento(sugestao.documento)})
        </button>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        {C("documento", "CNPJ ou CPF", "", { inputMode: "numeric" })}
        {C("razao", "Razão social / nome", "sm:col-span-2")}
        {C("email", "E-mail (opcional)", "sm:col-span-3", { className: campo.replace(" uppercase", "") })}
      </div>
      <div className="grid gap-3 sm:grid-cols-6">
        <div className="text-sm sm:col-span-2">
          <span className="mb-1 block text-suave">CEP</span>
          <div className="flex gap-2">
            <input
              value={valor.cep}
              onChange={(e) => set("cep", e.target.value)}
              inputMode="numeric"
              className={campo}
            />
            <button
              type="button"
              onClick={buscarCep}
              disabled={buscando}
              className="shrink-0 rounded-lg border border-borda px-3 text-xs hover:border-marca disabled:opacity-60"
            >
              {buscando ? "..." : "Buscar"}
            </button>
          </div>
          {erroCep && <span className="mt-0.5 block text-xs text-perigo">{erroCep}</span>}
        </div>
        {C("logradouro", "Endereço", "sm:col-span-3")}
        {C("numero", "Número")}
        {C("complemento", "Complemento", "sm:col-span-2")}
        {C("bairro", "Bairro", "sm:col-span-2")}
        {C("cidade", "Cidade")}
        {C("uf", "UF", "", { maxLength: 2 })}
      </div>
    </fieldset>
  );
}

export function BotaoCopiar({ texto, rotulo = "Copiar" }: { texto: string; rotulo?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setOk(true);
          setTimeout(() => setOk(false), 1500);
        } catch {
          setOk(false);
        }
      }}
      className="inline-flex items-center gap-1 rounded-md border border-borda px-2 py-1 text-xs text-suave hover:border-marca hover:text-texto"
    >
      {ok ? <Check size={14} className="text-green-400" /> : <Copy size={14} />} {ok ? "Copiado" : rotulo}
    </button>
  );
}
