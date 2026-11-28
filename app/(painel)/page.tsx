import { exigirTela } from "@/lib/acesso";
import { EmConstrucao } from "./em-construcao";

export default async function Dashboard() {
  const acesso = await exigirTela("dashboard");
  void acesso;
  return (
    <EmConstrucao
      etapa={8}
      descricao="Visão geral da operação do pátio, com números reais."
      itens={[
        "Veículos no pátio (0 KM / Seminovos)",
        "Entradas e saídas de hoje",
        "Aguardando aprovação",
        "Orçamentos abertos na oficina",
        "Previsão de diárias do mês",
      ]}
    />
  );
}
