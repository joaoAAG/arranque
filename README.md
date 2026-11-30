# Arranque

PWA pessoal para criar o hábito de treinar (ginásio + corrida). Local-first: todos os dados ficam no dispositivo (IndexedDB).

## Desenvolvimento

```bash
npm install
npm run dev        # servidor local
npm test           # testes Vitest
npm run build      # build de produção (dist/)
npm run preview    # servir o build em http://localhost:4173/arranque/
```

Os ícones são gerados a partir de `public/logo.svg` com `npm run icons`.

## Deploy (GitHub Pages)

1. Cria um repositório no GitHub (ex.: `arranque`) e faz push do branch `main`.
2. No repositório: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Cada push para `main` corre os testes e publica em `https://<utilizador>.github.io/<repositório>/`.
   O caminho base é calculado automaticamente a partir do nome do repositório.

## Instalar no iPhone

Abre o endereço no **Safari** → Partilhar → **Adicionar ao ecrã principal**. Usa sempre a app instalada:
no iOS os dados do Safari e da app instalada ficam guardados em separado.

## Lembretes (Web Push)

Os lembretes usam um pequeno serviço gratuito na Cloudflare (pasta [`worker/`](worker/)), que guarda
apenas a subscrição de notificações e o horário. Passo a passo em [`worker/README.md`](worker/README.md).

## Dados e privacidade

Tudo fica no iPhone (IndexedDB). Cópias de segurança: Definições → Exportar/Importar (JSON).
