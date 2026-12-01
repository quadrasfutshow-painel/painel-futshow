import { exigirTela } from "@/lib/acesso";
import { normalizarPlaca, placaValida } from "@/lib/placa";
import { FormOrcamento } from "../form-orcamento";
import { veiculosNoPatio } from "../veiculos-no-patio";

export default async function NovoOrcamento({ searchParams }: PageProps<"/orcamentos/novo">) {
  const acesso = await exigirTela("orcamentos");
  void acesso;
  const { placa } = await searchParams;
  const veiculos = await veiculosNoPatio();
  // Vindo da ficha do veículo (?placa=...), já deixa a placa preenchida.
  const pre = typeof placa === "string" && placaValida(placa) ? normalizarPlaca(placa) : undefined;

  return (
    <div>
      <h2 className="mb-4 text-lg font-semibold">Novo orçamento</h2>
      <FormOrcamento placasNoPatio={veiculos.map((v) => v.placa)} placaInicial={pre} />
    </div>
  );
}
