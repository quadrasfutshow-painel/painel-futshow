import { exigirTela } from "@/lib/acesso";
import { notFound, redirect } from "next/navigation";
import { carregarOrcamento } from "@/lib/orcamento";
import { FormOrcamento } from "../../form-orcamento";

export default async function EditarOrcamento({ params }: PageProps<"/orcamentos/[id]/editar">) {
  const acesso = await exigirTela("orcamentos");
  void acesso;
  const { id } = await params;
  const o = await carregarOrcamento(id);
  if (!o) notFound();
  if (o.situacao !== "aberto") redirect(`/orcamentos/${id}`); // só edita enquanto aberto

  return (
    <div>
      <h2 className="mb-4 text-lg font-semibold">Editar orçamento</h2>
      <FormOrcamento
        veiculos={[{ estadiaId: o.estadiaId, placa: o.placa }]}
        inicial={{
          id: o.id,
          estadiaId: o.estadiaId,
          modelo: o.modelo ?? "",
          data: o.data,
          observacoes: o.observacoes ?? "",
          itens: o.itens,
        }}
      />
    </div>
  );
}
