"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, CheckCircle2, X } from "lucide-react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { comprimirImagem } from "@/lib/comprimir-imagem";
import { agoraParaInput } from "@/lib/datas";
import { formatarPlaca, normalizarPlaca, placaValida } from "@/lib/placa";
import type { Categoria } from "@/lib/tipos";
import { registrarEntrada } from "./actions";

const MAX_FOTOS = 8;

export function FormEntrada() {
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  const [placa, setPlaca] = useState("");
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [entrada, setEntrada] = useState(() => agoraParaInput());
  const [avaria, setAvaria] = useState<boolean | null>(null);
  const [avariaDescricao, setAvariaDescricao] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [fotos, setFotos] = useState<File[]>([]);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const inputFotos = useRef<HTMLInputElement>(null);

  const placaNormalizada = normalizarPlaca(placa);
  const placaIncompleta = placaNormalizada.length > 0 && placaNormalizada.length < 7;
  const placaErrada = placaNormalizada.length >= 7 && !placaValida(placaNormalizada);

  function limpar() {
    setPlaca("");
    setCategoria("");
    setEntrada(agoraParaInput());
    setAvaria(null);
    setAvariaDescricao("");
    setObservacoes("");
    setFotos([]);
  }

  function adicionarFotos(lista: FileList | null) {
    if (!lista) return;
    const novas = Array.from(lista).filter((f) => f.type.startsWith("image/"));
    setFotos((atuais) => [...atuais, ...novas].slice(0, MAX_FOTOS));
    if (inputFotos.current) inputFotos.current.value = "";
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setSucesso("");

    if (!placaValida(placaNormalizada)) return setErro("Placa inválida. Use ABC1D23 ou ABC-1234.");
    if (!categoria) return setErro("Escolha a categoria: 0 KM ou Seminovo.");
    if (avaria === null) return setErro("Informe se o veículo tem avaria.");

    iniciar(async () => {
      const r = await registrarEntrada({
        placa: placaNormalizada,
        categoria,
        entrada,
        avaria,
        avariaDescricao,
        observacoes,
      });
      if (!r.ok) {
        setErro(r.erro);
        return;
      }

      // Fotos: comprimidas no celular e enviadas direto para o armazenamento.
      let falhas = 0;
      if (avaria && fotos.length > 0) {
        const supabase = criarClienteNavegador();
        for (const foto of fotos) {
          try {
            const blob = await comprimirImagem(foto);
            const caminho = `${r.dados.estadiaId}/${crypto.randomUUID()}.jpg`;
            const up = await supabase.storage
              .from("avarias")
              .upload(caminho, blob, { contentType: "image/jpeg" });
            if (up.error) throw up.error;
            const reg = await supabase
              .from("estadia_fotos")
              .insert({ estadia_id: r.dados.estadiaId, caminho });
            if (reg.error) throw reg.error;
          } catch {
            falhas++;
          }
        }
      }

      limpar();
      setSucesso(
        `Entrada de ${formatarPlaca(r.dados.placa)} registrada. Aguardando aprovação.` +
          (falhas ? ` Atenção: ${falhas} foto(s) não foram enviadas.` : ""),
      );
      router.refresh();
    });
  }

  const botao = (ativo: boolean) =>
    `flex-1 rounded-lg border py-3 text-sm font-semibold transition ${
      ativo
        ? "border-marca bg-marca text-black"
        : "border-borda bg-fundo text-zinc-300 hover:border-zinc-500"
    }`;

  return (
    <form onSubmit={enviar} className="space-y-5 rounded-2xl border border-borda bg-painel p-4 sm:p-6">
      <div>
        <label htmlFor="placa" className="mb-1 block text-sm text-suave">
          Placa *
        </label>
        <input
          id="placa"
          value={placa}
          onChange={(e) => setPlaca(e.target.value.toUpperCase())}
          maxLength={8}
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="ABC1D23 ou ABC-1234"
          className="w-full rounded-lg border border-borda bg-fundo px-3 py-3 text-2xl font-bold tracking-widest uppercase outline-none placeholder:text-base placeholder:font-normal placeholder:tracking-normal focus:border-marca"
        />
        {(placaIncompleta || placaErrada) && (
          <p className="mt-1 text-xs text-perigo">
            {placaIncompleta ? "Placa incompleta (7 caracteres)." : "Formato inválido."}
          </p>
        )}
      </div>

      <div>
        <p className="mb-1 text-sm text-suave">Categoria *</p>
        <div className="flex gap-2">
          <button type="button" className={botao(categoria === "0KM")} onClick={() => setCategoria("0KM")}>
            0 KM
          </button>
          <button
            type="button"
            className={botao(categoria === "SEMINOVO")}
            onClick={() => setCategoria("SEMINOVO")}
          >
            Seminovo
          </button>
        </div>
      </div>

      <div>
        <label htmlFor="entrada" className="mb-1 block text-sm text-suave">
          Data e hora de entrada *
        </label>
        <input
          id="entrada"
          type="datetime-local"
          value={entrada}
          onChange={(e) => setEntrada(e.target.value)}
          required
          className="w-full rounded-lg border border-borda bg-fundo px-3 py-2.5 outline-none focus:border-marca"
        />
      </div>

      <div>
        <p className="mb-1 text-sm text-suave">Avaria? *</p>
        <div className="flex gap-2">
          <button type="button" className={botao(avaria === false)} onClick={() => setAvaria(false)}>
            Não
          </button>
          <button type="button" className={botao(avaria === true)} onClick={() => setAvaria(true)}>
            Sim
          </button>
        </div>
      </div>

      {avaria && (
        <div className="space-y-3 rounded-xl border border-marca/40 bg-marca/5 p-3">
          <div>
            <label htmlFor="avaria-desc" className="mb-1 block text-sm text-suave">
              Descrição da avaria *
            </label>
            <textarea
              id="avaria-desc"
              value={avariaDescricao}
              onChange={(e) => setAvariaDescricao(e.target.value)}
              rows={2}
              placeholder="Ex.: risco na porta traseira esquerda"
              className="w-full rounded-lg border border-borda bg-fundo px-3 py-2 outline-none focus:border-marca"
            />
          </div>

          <div>
            <p className="mb-1 text-sm text-suave">Fotos (opcional, até {MAX_FOTOS})</p>
            <input
              ref={inputFotos}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => adicionarFotos(e.target.files)}
              className="hidden"
              id="fotos"
            />
            {fotos.length < MAX_FOTOS && (
              <label
                htmlFor="fotos"
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-borda bg-fundo px-3 py-2 text-sm hover:border-marca"
              >
                <Camera size={16} /> Tirar / escolher foto
              </label>
            )}
            {fotos.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {fotos.map((f, i) => (
                  <li
                    key={`${f.name}-${i}`}
                    className="flex items-center gap-1 rounded-md bg-painel-2 px-2 py-1 text-xs"
                  >
                    Foto {i + 1}
                    <button
                      type="button"
                      aria-label={`Remover foto ${i + 1}`}
                      onClick={() => setFotos((l) => l.filter((_, j) => j !== i))}
                      className="text-suave hover:text-perigo"
                    >
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <div>
        <label htmlFor="obs" className="mb-1 block text-sm text-suave">
          Observações
        </label>
        <textarea
          id="obs"
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          rows={2}
          className="w-full rounded-lg border border-borda bg-fundo px-3 py-2 outline-none focus:border-marca"
        />
      </div>

      {erro && (
        <p role="alert" className="rounded-lg border border-perigo/40 bg-perigo/10 p-3 text-sm text-perigo">
          {erro}
        </p>
      )}
      {sucesso && (
        <p role="status" className="flex items-start gap-2 rounded-lg border border-green-500/40 bg-green-500/10 p-3 text-sm text-green-400">
          <CheckCircle2 size={18} className="shrink-0" /> {sucesso}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-lg bg-marca py-3 text-base font-semibold text-black transition hover:bg-marca-forte disabled:opacity-60"
      >
        {enviando ? "Registrando..." : "Registrar entrada"}
      </button>
    </form>
  );
}
