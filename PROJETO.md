# Painel Operacional Guinas Park — Barra Funda

Arquivo de estado do projeto: decisões tomadas e onde paramos.
Atualizado a cada etapa, para que nada se perca entre conversas.

> **Status (27/11/2026, fim do dia):** etapa 3 publicada em https://painel-futshow.vercel.app.
> Etapa 4 (Entradas + Aprovação) **programada, mas ainda não testada nem publicada**, na branch `etapa-4-entradas-aprovacao`.
>
> **Para retomar:**
> 1. `cd C:\Users\LUCAS\Desktop\painel-futshow` e `git switch etapa-4-entradas-aprovacao`
> 2. `npm run dev` e abrir http://localhost:3000 (entrar com o usuário admin)
> 3. Testar Entradas e Aprovação (placas de teste começando com `TST`); depois apagar os registros de teste
> 4. Se estiver ok: juntar na `main` e enviar (`git push origin main`) para publicar
>
> Decisão tomada na etapa 4 (a confirmar com o usuário): entrada errada é **cancelada** na Aprovação, com motivo obrigatório (não é apagada); a portaria registra de novo.
> Ainda falta: valores das tarifas de diária (por enquanto o aprovador digita o valor).

---

## 1. Identidade

- Nome do sistema: **Guinas Park** — logo "GP Gestão de Frotas" (enviado em 27/11/2026; falta o arquivo original, de preferência PNG transparente).
- Empresa: Guinas Park Estacionamento com Serv Ltda — Rua Inocêncio Tobias, 75, Barra Funda, São Paulo/SP.
- Visual: **tema escuro**, cores **preto, laranja e branco** (do logo). Precisa funcionar bem no celular.
- Nome técnico mantido: repositório e endereço `painel-futshow`.
- Projeto independente do sistema **Controle do Pátio / Contagem semanal**. Não misturar contas, bancos, repositórios ou deploys.

## 2. Contas e serviços (todas no e-mail do projeto, não na conta `esquina60`)

| Serviço | Onde |
|---|---|
| GitHub | `quadrasfutshow-painel/painel-futshow` (privado) |
| Vercel | equipe PAINEL FUTSHOW — https://painel-futshow.vercel.app (publica sozinho a cada envio na branch `main`) |
| Supabase | organização Guinas Park, projeto `painel-guinas-park` (região São Paulo). Cadastro público desligado; usuários criados em Authentication > Users |

Banco: estrutura em `supabase/migrations/` (rodada no SQL Editor). Teste das regras: `supabase/testes/teste_regras.sql` (não deixa dados; todas as linhas devem dar `ok = true`).

Segredos (chaves, senha do banco) nunca vão para o repositório nem para o chat.

Referência visual antiga: `C:\Users\LUCAS\Desktop\painel-operacional\public\painel.html`. O projeto Supabase antigo (`vfllnwjkdtdniwzidwwi`) não existe mais.

---

## 3. Fluxo operacional

```
PORTARIA        →  APROVAÇÃO            →  PÁTIO           →  SAÍDA                →  FINANCEIRO
Entrada            confere avarias         (Oficina, se       "Registrar saída"       diárias: mês seguinte
                   e define a diária       precisar)          na ficha do veículo     oficina: no mesmo dia
```

Cliente único por enquanto: **Stellantis** (campo "empresa" interno, já preenchido, para permitir outras empresas no futuro).

## 4. Menu

1. Dashboard
2. Entradas (portaria)
3. Aprovação
4. Veículos (ficha por placa)
5. Programações
6. Oficina
7. Financeiro
8. Relatórios
9. Usuários
10. Configurações

Removidos: **Lavagem** e **Retiradas** (a saída passa a ser registrada na ficha do veículo).

## 5. Regras por módulo

### Entradas (portaria)
- Obrigatórios: **placa** e **categoria**.
- Placa nos formatos **Mercosul (ABC1D23)** e **antigo (ABC-1234)**; validada e gravada num formato padrão (maiúsculas, sem traço).
- Categoria: **0 KM** ou **Seminovo**.
- **Data e hora de entrada** (preenchidas com o momento atual, editáveis).
- **Avaria: Sim / Não.** Se "Sim": descrição e **fotos opcionais**.
- **Observações.**
- Removidos: cor, cliente/empresa, localização no pátio, valor da diária, modelo.
- Placa já no pátio → aviso e bloqueio. Placa que já saiu e voltou → nova estadia, histórico mantido.
- A portaria não vê valores.

### Aprovação
- Duas colunas fixas: **0 KM** | **Seminovos**.
- O aprovador confere a avaria e **define o valor da diária** (sugestão: escolher de uma tabela de tarifas em Configurações, com ajuste manual).
- Só depois de aprovado o veículo conta como "no pátio".
- *A definir:* o que acontece quando o aprovador encontra um erro (corrige ele mesmo ou devolve à portaria).

### Veículos (ficha por placa)
- Busca por placa. Ficha com **todo o histórico**: estadias, avarias/fotos, aprovações, mudanças de diária, orçamentos, saídas, valores.
- **Registrar saída** (botão na ficha): **como o carro saiu** (obrigatório) e **condutor** (opcional). Data, hora e operador gravados automaticamente.
- Sugestão: não permitir saída de veículo ainda não aprovado.

### Oficina (orçamentos)
- Placa escolhida entre os veículos no pátio; **modelo digitado só aqui**.
- Lista única de **serviços**, linha a linha: quantidade (padrão 1), descrição, valor unitário. Total da linha = quantidade × valor.
- **Total geral somado automaticamente.**
- Gera **PDF no modelo atual**: cabeçalho com logo e endereço da Guinas Park, Cliente, Data, Veículo (placa + modelo), Serviços, Total geral.
- Cobrança **no mesmo dia** (não entra no fechamento mensal de diárias).
- Observação: a planilha de exemplo atual soma errado (R$ 150 + 250 + 250 = R$ 650, mas mostra R$ 250).

### Financeiro
- Histórico de cobrança por placa.
- **Fechamento mensal**: gera **Excel** com todos os veículos do mês, de uma vez, e marca o mês como "enviado".
- Colunas sugeridas: placa, categoria, entrada, saída, dias no mês, carência, dias cobrados, diária, total.

### Dashboard
- Reflete o novo fluxo: no pátio (0 KM / Seminovo), entradas hoje, aguardando aprovação, orçamentos abertos, saídas hoje, previsão do mês.

### Programações, Relatórios, Usuários, Configurações
- Permanecem. **Programações:** função a definir (Lavagem e Retiradas saíram).
- Configurações: tabela de tarifas de diária, carência (3 dias).

## 6. Regra de cobrança das diárias (confirmada)

1. Cobrança **por mês de permanência**, enviada **no mês seguinte**.
2. **Contam o dia da entrada e o dia da saída.**
3. **Carência de 3 dias (forma A):** os 3 primeiros dias de cada estadia são sempre grátis.
4. **Cada nova entrada ganha nova carência** de 3 dias.
5. A carência é contínua e pode atravessar a virada do mês.
6. Veículo ainda no pátio no fim do mês **entra no fechamento** com os dias daquele mês.
7. Mudança no valor da diária vale **só dali para frente** (histórico de valores com data e responsável).

Exemplos:

| Situação | Resultado |
|---|---|
| Ficou 1 a 3 dias | 0 diárias |
| Entrou 20/11, saiu 10/12 | novembro: 11 − 3 = **8** (cobrado em dezembro); dezembro: **10** (cobrado em janeiro) |
| Entrou 30/11 | carência 30/11, 01/12, 02/12 → novembro 0; dezembro cobra a partir de 03/12 |
| Ficou 01/11 a 05/11 e voltou 20/11 | 1ª estadia: 2 diárias; 2ª estadia: nova carência a partir de 20/11 |
| Diária R$ 30 de 01/11; muda para R$ 40 em 10/11; sai 15/11 | 04–09/11: 6 × 30 = 180; 10–15/11: 6 × 40 = 240; total **R$ 420** |

## 7. Usuários e acesso

- **Login obrigatório** desde o início, com perfil administrador.
- Toda ação registra **quem fez e quando**.
- Perfis (Portaria, Aprovador, Oficina, Financeiro, Admin) serão definidos depois pelo usuário.

---

## 8. Ordem de construção

1. [x] Base: Next.js + GitHub + Vercel.
2. [x] Regras levantadas (esta página).
3. [x] Layout (tema escuro, logo, menu, celular) + login + banco Supabase. Variáveis do Supabase configuradas na Vercel (Production e Preview).
4. [ ] Entradas + Aprovação.
5. [ ] Veículos: ficha por placa, histórico e registrar saída.
6. [ ] Oficina: orçamentos + PDF.
7. [ ] Financeiro: cálculo de diárias + fechamento mensal em Excel.
8. [ ] Dashboard.
9. [ ] Programações, Relatórios, Usuários (perfis), Configurações.
10. [ ] Teste com a equipe no celular, ajustes, backup.

Cada etapa: construir → usuário testa → ajustar → publicar com autorização.

## 9. Pendências

- Arquivo original do logo.
- Função da aba Programações.
- O que fazer quando a aprovação encontra erro na entrada.
- Opções de "como o carro saiu" (texto livre ou lista).
- Tabela de tarifas de diária (valores).
- Definição dos perfis de acesso.
