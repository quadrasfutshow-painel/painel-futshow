import { EmConstrucao } from "../em-construcao";

export default function Usuarios() {
  return (
    <EmConstrucao
      etapa={9}
      descricao="Cadastro de usuários e perfis de acesso."
      itens={[
        "Perfis a definir: Portaria, Aprovador, Oficina, Financeiro, Admin",
      ]}
    />
  );
}
