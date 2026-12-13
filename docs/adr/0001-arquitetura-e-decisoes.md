# ADR 0001 — Arquitetura e decisões principais

Status: aceito · Data: 2026-12-13

## Contexto

ERP web (estoque, fornecedores, painel) em produção pública com planos
gratuitos: painel na Vercel, API no Render, PostgreSQL no Neon e cache
Redis no Upstash. Precisa demonstrar operação real sem custo.

## Decisões

1. **Front e API separados, contrato por variável de ambiente.**
   Painel React/Vite na Vercel consome a API via `VITE_API_BASE_URL`;
   API Node/TypeScript no Render. Deploy independente de cada lado.
   *Trade-off:* CORS precisa ser configurado e o painel depende da API
   acordada (plano free hiberna, primeira requisição ~50s).

2. **PostgreSQL (Neon) como fonte de verdade, Redis (Upstash) como cache.**
   Estoque e fornecedores persistem no banco; Redis acelera leituras
   frequentes. Seed com 8 produtos e 3 fornecedores para demonstração.

3. **Ambiente reproduzível com Docker Compose.**
   `docker-compose.yml` sobe a stack local equivalente à de produção,
   sem depender dos serviços hospedados.

4. **Testes e CI.**
   Testes do servidor (estoque e validação) rodam no GitHub Actions a
   cada push; CI vermelho bloqueia a confiança no deploy.

## Diagrama (C4 — contêineres)

```mermaid
flowchart LR
  Usuario[Usuário] --> Painel[Painel React · Vercel]
  Painel -->|HTTPS/JSON| API[API Node + TypeScript · Render]
  API --> DB[(PostgreSQL · Neon)]
  API --> Cache[(Redis · Upstash)]
```

## Limitações conhecidas

- Painel abre direto nos dados, sem login — decisão de demonstração;
  antes de uso real com dados de cliente, adicionar autenticação.
- Planos gratuitos: API hiberna após inatividade (~50s para acordar) e
  deploy automático por push nem sempre está ligado no Render.
- Produto de teste (TST-001) permanece no banco de demonstração.
