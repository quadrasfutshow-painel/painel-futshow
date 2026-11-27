# Painel Operacional FutShow — Barra Funda

Arquivo de estado do projeto: decisões tomadas e onde paramos.
Atualizado a cada etapa, para que nada se perca entre conversas.

## Identidade

- Nome na tela: **Painel Operacional FutShow | Barra Funda** (decidido em 27/11/2026; substitui "Stellantis").
- Projeto independente do sistema **Controle do Pátio / Contagem semanal**. Não misturar contas, bancos, repositórios ou deploys.

## Contas e serviços (todas no e-mail do projeto, não na conta `esquina60`)

| Serviço | Onde |
|---|---|
| GitHub | `quadrasfutshow-painel/painel-futshow` (privado) |
| Vercel | equipe PAINEL FUTSHOW — https://painel-futshow.vercel.app (publica sozinho a cada envio na branch `main`) |
| Supabase | conta criada; projeto ainda **não** criado (fica para a etapa do banco) |

Segredos (chaves, senha do banco) nunca vão para o repositório nem para o chat.

## Referência

- Painel antigo (só referência visual): `C:\Users\LUCAS\Desktop\painel-operacional\public\painel.html`.
- O projeto Supabase antigo (`vfllnwjkdtdniwzidwwi`) não existe mais.

## Etapas

1. [x] Base: Next.js + GitHub + Vercel.
2. [ ] Regras: receber observações dos testes de cada aba e aprovar requisitos por módulo.
3. [ ] Banco e login: Supabase, tabelas, usuários e perfis.
4. [ ] Módulos, um por vez (Veículos e Entradas primeiro).
5. [ ] Uso real: teste com a equipe no celular, ajustes, backup.

## Decisões pendentes

- Regras de diárias/tarifas, autorização de retirada, lavagem por categoria, perfis de usuário.
