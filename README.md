# Aurenza ERP

> **Do estoque à decisão: uma operação inteira, em um só painel.**

O Aurenza é um projeto de ERP criado por **J64D** para demonstrar uma experiência de gestão operacional moderna. O painel reúne estoque, compras, fornecedores e indicadores em uma interface pensada para dar clareza ao dia a dia de uma pequena ou média empresa.

Este repositório está público no GitHub **como parte do portfólio de J64D**. A interface funciona como demonstração independente; a API e o banco de dados são disponibilizados para explorar a arquitetura e os fluxos de backend.

## Captura do painel

![Painel Aurenza ERP](screenshots/dashboard.png)

## O que dá para explorar

- **Visão geral:** indicadores operacionais e alertas de estoque baixo.
- **Produtos:** catálogo, categorias, busca, custo, preço e estoque mínimo.
- **Movimentações:** entradas, saídas e histórico; saídas acima do saldo disponível são bloqueadas.
- **Compras:** criação e recebimento de pedidos, com atualização de estoque.
- **Fornecedores:** cadastro e consulta de fornecedores.
- **Relatórios:** exportação de dados de estoque para CSV.
- **Experiência de uso:** navegação responsiva, tema claro/escuro e dados demonstrativos.

## Stack

| Camada | Tecnologias |
|---|---|
| Painel web | React, TypeScript, Vite, Lucide |
| API | Node.js, Express, TypeScript, Zod |
| Persistência | PostgreSQL |
| Cache | Redis |
| Ambiente local | Docker Compose |

## Executar o painel demonstrativo

Requisitos: Node.js e npm.

Na pasta `Aurenza`:

```powershell
npm install
npm run dev
```

Abra `http://localhost:5173`. O painel usa dados em memória: alterações feitas na interface não são persistidas e são reiniciadas ao recarregar a página. A API descrita abaixo é um serviço separado.

## Executar a API

Requisitos: Node.js, npm e Docker Desktop.

Na pasta `Aurenza`, inicie PostgreSQL e Redis:

```powershell
docker compose up -d
```

Na mesma janela do PowerShell, configure as variáveis para a sessão local e inicie a API:

```powershell
$env:PORT = "4000"
$env:DATABASE_URL = "postgres://aurenza:aurenza_dev@localhost:5432/aurenza"
$env:REDIS_URL = "redis://localhost:6379"
$env:CLIENT_ORIGIN = "http://localhost:5173"
Set-Location server
npm install
npm run migrate
npm run dev
```

A API fica em `http://localhost:4000`. Verifique o banco e o cache em `GET /api/v1/health`. Os valores de acesso do Docker Compose são **somente para desenvolvimento local**; não os reutilize em ambientes expostos.

### Rotas disponíveis

| Método | Rota | Ação |
|---|---|---|
| `GET`, `POST` | `/api/v1/products` | Consultar e cadastrar produtos |
| `GET`, `POST` | `/api/v1/suppliers` | Consultar e cadastrar fornecedores |
| `GET`, `POST` | `/api/v1/stock-movements` | Consultar e registrar movimentações |
| `GET`, `POST` | `/api/v1/purchase-orders` | Consultar e criar pedidos de compra |
| `POST` | `/api/v1/purchase-orders/:id/receive` | Receber um pedido e atualizar o estoque |

As operações de estoque usam transações e bloqueio de linha no PostgreSQL para evitar saldo negativo. O recebimento de um pedido atualiza o estoque, registra a movimentação e altera o status do pedido na mesma transação. A listagem de produtos usa cache Redis com invalidação após alterações.

## Scripts

Na raiz do painel: `npm run dev`, `npm run build` e `npm run preview`.

Em `server`: `npm run dev`, `npm run build`, `npm start` e `npm run migrate`.

## Autoria e uso

**© 2026 J64D. Todos os direitos reservados sobre o código e os materiais originais deste projeto.**

Este projeto é publicado para apresentação de portfólio. Nos termos da plataforma, o GitHub pode permitir que usuários visualizem e criem forks de repositórios públicos. Um fork não transfere a autoria nem concede autorização para usar o código fora dos recursos e termos do GitHub, distribuir cópias independentes, incorporar o projeto em outro produto ou explorá-lo comercialmente.

Qualquer utilização além do permitido pela plataforma — incluindo venda do projeto, de partes dele ou de versões modificadas — requer autorização prévia e expressa de J64D. Componentes de terceiros continuam sujeitos às respectivas licenças.

Para solicitar autorização, entre em contato com **J64D** pelo perfil ou pelos canais associados a este portfólio.

## Limitações conhecidas

- Painel sem login (demonstração pública) — autenticação é o próximo passo antes de dados reais de cliente.
- API no plano gratuito hiberna após inatividade; primeira requisição pode levar ~50s.
- Decisões arquiteturais documentadas em [docs/adr/0001-arquitetura-e-decisoes.md](docs/adr/0001-arquitetura-e-decisoes.md).
