# Gaturamo Food

App de pedidos white-label para restaurantes (um produto VORTYX).

- `loja.html?s=<slug>` — loja do cliente: cardápio, sacola, pedido, Pix copia e cola com QR e acompanhamento em tempo real.
- `painel.html` — equipe da loja: cozinha ao vivo (com som e comanda), pedidos do dia, cardápio, loja/Pix/bairros, equipe por convite e resumo de vendas.

Backend: Supabase (Postgres + RLS + Realtime). Toda regra de preço é recalculada no servidor (`place_order`); o cliente nunca define valores.
Frontend estático, sem build: publica direto no GitHub Pages.

## Módulos
- **Cozinha**: pedidos ao vivo com som, desfazer, comanda e alerta de Pix não confirmado.
- **Mesas**: garçom abre mesa, lança pedidos (vão para a cozinha), marca "levado à mesa" e fecha a conta com 10%, desconto, divisão por pessoa e vários pagamentos. Total sempre recalculado no servidor (`close_tab`).
- **Financeiro** (só dono): compras (manual e XML de NF-e), despesas fixas/variáveis, folha (mensal, diária, por entrega), outras vendas, lucro real, ponto de equilíbrio, custo da hora aberta e da mesa vazia.
- **App instalável**: cada loja tem ícone e manifesto em `m/`.

## Nova loja (por enquanto feito pela VORTYX)
1. Inserir a loja em `stores` (slug, nome, cores, chave Pix) e pegar o `invite_owner`.
2. `python3 tools/manifest.py <slug> "<Nome>" <INICIAIS> <cor1> <cor2>` e publicar `m/`.
3. Mandar ao dono: link do painel + código de dono. Link da loja: `loja.html?s=<slug>`.
