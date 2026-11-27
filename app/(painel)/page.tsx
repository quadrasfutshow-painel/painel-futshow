import { EmConstrucao } from "./em-construcao";

export default function Dashboard() {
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
