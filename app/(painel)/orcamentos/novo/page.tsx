import { exigirTela } from "@/lib/acesso";
import { FormOrcamento } from "../form-orcamento";
import { veiculosNoPatio } from "../veiculos-no-patio";

export default async function NovoOrcamento({ searchParams }: PageProps<"/orcamentos/novo">) {
  const acesso = await exigirTela("orcamentos");
  void acesso;
  const { placa } = await searchParams;
  const veiculos = await veiculosNoPatio();
  // Vindo da ficha do veículo (?placa=...), já deixa a placa escolhida.
  const pre = veiculos.find((v) => v.placa === placa);

  return (
    <div>
      <h2 className="mb-4 text-lg font-semibold">Novo orçamento</h2>
      <FormOrcamento veiculos={veiculos} estadiaInicial={pre?.estadiaId} />
    </div>
  );
}
