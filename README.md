# Gaturamo Food

App de pedidos white-label para restaurantes (um produto VORTYX).

- `loja.html?s=<slug>` — loja do cliente: cardápio, sacola, pedido, Pix copia e cola com QR e acompanhamento em tempo real.
- `painel.html` — equipe da loja: cozinha ao vivo (com som e comanda), pedidos do dia, cardápio, loja/Pix/bairros, equipe por convite e resumo de vendas.

Backend: Supabase (Postgres + RLS + Realtime). Toda regra de preço é recalculada no servidor (`place_order`); o cliente nunca define valores.
Frontend estático, sem build: publica direto no GitHub Pages.
