import { exigirTela } from "@/lib/acesso";
import { notFound, redirect } from "next/navigation";
import { carregarOrcamento } from "@/lib/orcamento";
import { FormOrcamento } from "../../form-orcamento";
import { veiculosNoPatio } from "../../veiculos-no-patio";

export default async function EditarOrcamento({ params }: PageProps<"/orcamentos/[id]/editar">) {
  const acesso = await exigirTela("orcamentos");
  void acesso;
  const { id } = await params;
  const [o, veiculos] = await Promise.all([carregarOrcamento(id), veiculosNoPatio()]);
  if (!o) notFound();
  if (o.situacao === "pago" || o.situacao === "cancelado") redirect(`/orcamentos/${id}`);

  return (
    <div>
      <h2 className="mb-4 text-lg font-semibold">Editar orçamento Nº {o.numero}</h2>
      <FormOrcamento
        placasNoPatio={veiculos.map((v) => v.placa)}
        inicial={{
          id: o.id,
          cliente: o.cliente,
          placa: o.placa,
          os: o.os ?? "",
          notaFiscal: o.notaFiscal ?? "",
          aposDia25: o.aposDia25,
          modelo: o.modelo ?? "",
          data: o.data,
          observacoes: o.observacoes ?? "",
          itens: o.itens,
        }}
      />
    </div>
  );
}
