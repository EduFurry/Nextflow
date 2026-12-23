# Fluxora

Aplicação web para substituir planilhas na coleta e na organização de dados.

Cada área de trabalho define as próprias **entidades** (Clientes, Produtos, Vendas…), os **campos** delas e os **formulários** de preenchimento. Tudo isso fica guardado como configuração: o sistema não cria uma tabela no banco para cada entidade.

> Projeto em desenvolvimento (MVP). O foco atual é a **manipulação de dados**: entrada pelos usuários, edição, exclusão e integridade dos registros.

## Funcionalidades

### Já implementado

- **Login** com sessão no banco, cookie HttpOnly e token assinado. Não há cadastro público: a equipe de TI cria os usuários.
- **Áreas de trabalho.** Funcionam como pastas do OneDrive empresarial: cada uma tem um dono e nasce particular.
- **Edição de entidades.** Os campos podem ser renomeados, adicionados ou ocultados.
- **Construtor de formulários.** Os campos são arrastados para linhas de uma grade de 12 colunas, com larguras de 1/4, 1/3, 1/2, 2/3, 3/4 ou inteira, e podem ter rótulo próprio.
- **Registros.** O formulário fica em cima e a tabela paginada embaixo. Clicar numa linha abre o registro para edição. A tabela usa os rótulos e a ordem do formulário.
- **Integridade dos dados:**
  - **Identidade do campo:** cada campo tem uma chave UUID imutável. Renomear não afeta os dados.
  - **Excluir um campo** apenas o oculta. Os valores são preservados.
  - **Referências** entre registros são feitas pelo ID.
  - **Bloqueios:** o sistema não exclui um registro, nem uma entidade, enquanto outra entidade apontar para ele. Também não troca o tipo de um campo que já tem valores.
  - **Garantias do banco:** chaves estrangeiras `RESTRICT` e transações com trava contra edições simultâneas.

### Planejado

- **Integrações com APIs externas.** Fluxos configuráveis que buscam ou enviam dados para outros sistemas. Exemplo: ler pedidos da API do **WooCommerce** e, com um mapa de valores e etapas de processamento, gravá-los como registros de uma entidade.
- **Dashboards** montados a partir dos dados das entidades.
- **WhatsApp** integrado aos fluxos de dados, usando a biblioteca [Baileys](https://github.com/WhiskeySockets/Baileys).
- **Arquivos com tags**, guardados e organizados para facilitar a pesquisa.
- **Automações e fluxos de processos** entre entidades.
- **Recursos de CRM e colaboração.**
- **Restauração de campos ocultos.**

## Tecnologias

| Camada | Tecnologia |
|---|---|
| Aplicação | Next.js 16 (App Router, Server Actions), React 19, TypeScript |
| Interface | Tailwind CSS v4, shadcn/ui (Base UI), Lucide, sonner, dnd-kit |
| Banco | MariaDB em Docker, Prisma 7 com `@prisma/adapter-mariadb` |
| Segurança | Argon2 (senhas), jose (token de sessão), zod (validação) |

## Como rodar localmente

Pré-requisitos: Node.js, Docker e um certificado HTTPS local. O script `dev` usa HTTPS; o certificado pode ser gerado com o [mkcert](https://github.com/FiloSottile/mkcert).

1. **Variáveis de ambiente.** Crie um `.env` na raiz. Ele é usado pelo Docker Compose e pelo Prisma e **nunca** deve ir para o Git.

   ```env
   DB_NAME=fluxora
   DB_ROOT_PASSWORD=
   DB_HOST=127.0.0.1
   DB_PORT=3307
   SESSION_SECRET=
   COOKIE_NAME=
   SESSION_DURATION=
   ARGON_SECRET=
   ```

2. **Banco de dados.** A porta fica publicada só em `127.0.0.1`.

   ```bash
   docker compose up -d db
   ```

3. **Dependências e schema.**

   ```bash
   npm install
   npx prisma db push
   npx prisma generate
   ```

4. **Servidor de desenvolvimento.** Ele sobe na porta 5500.

   ```bash
   npm run dev
   ```

5. **Usuário de teste.** Fora de produção, `GET /api/usuario` cria um usuário de teste. Em produção, os usuários são criados por script direto no banco.

### Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento (HTTPS, porta 5500) |
| `npm run build` | Build de produção |
| `npm run start` | Servidor de produção |
| `npm run format` | Formata o código com Prettier |

## Estrutura

```
prisma/
  schema.prisma      # fonte da verdade do banco
  migracoes/         # scripts que transformam dados existentes
src/
  app/
    actions/         # Server Actions (entidades, formulários, registros)
    api/             # rotas HTTP (login)
    dashboard/       # telas autenticadas
    login/
  components/        # componentes de interface
  lib/
    schemas/         # validações zod
    acesso.ts        # permissões por área, entidade e formulário
    integridade.ts   # transações, travas e checagem de referências
    session.ts       # sessão e cookie
```

## Modelo de dados

- **Definição dos dados:**
  - `entidades`;
  - `campos_entidade`, em que a `chave` UUID identifica o campo.
- **Apresentação:**
  - `formularios`;
  - `campos_formulario`, que guarda rótulo, linha, ordem e largura.
- **Dados:**
  - `registros`, com os valores em JSON indexados pela chave do campo;
  - `registros_relacionamentos`, com os vínculos entre registros pelo ID.
- **Acesso:**
  - `espacos_trabalho`;
  - `membros_espaco`;
  - `compartilhamentos_entidade`;
  - `compartilhamentos_formulario`;
  - `sessoes`.

### Migrações de dados

As mudanças que só alteram a estrutura usam `npx prisma db push`.

As que transformam dados existentes têm um script em `prisma/migracoes/`, que deve rodar **antes** do `db push`. Os scripts simulam por padrão e só gravam com `--aplicar`, numa transação única com conferência:

```bash
node prisma/migracoes/001-chaves-uuid.mjs            # simulação
node prisma/migracoes/001-chaves-uuid.mjs --aplicar  # grava
```

## Licença

[MIT](LICENSE)
