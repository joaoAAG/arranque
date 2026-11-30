# Lembretes do Arranque (Cloudflare Worker)

Pequeno serviço gratuito que envia as notificações de lembrete para o iPhone nos dias e à hora que
escolheres na app.

**O que guarda:** só o endereço de notificações do teu iPhone (dado pela Apple), os dias/hora e o fuso
horário. **Nunca** recebe dados de treino.

**Custo:** 0 € (plano gratuito da Cloudflare: Workers + KV + Cron, muito abaixo dos limites).

---

## Antes de começar

- Uma conta gratuita em <https://dash.cloudflare.com/sign-up> (não pede cartão).
- **Node.js 20 ou mais recente** no PC: <https://nodejs.org> (versão LTS). Funciona em Windows e Linux.
- O código da app no PC:

  ```bash
  git clone https://github.com/joaoAAG/arranque.git
  ```

Abre um terminal (no Windows: *PowerShell*) e entra na pasta do serviço:

```bash
cd arranque/worker
```

## 1. Instalar as ferramentas

```bash
npm install
```

## 2. Entrar na Cloudflare

```bash
npx wrangler login
```

Abre o browser; aceita o acesso. Volta ao terminal.

## 3. Criar o armazenamento (KV)

```bash
npx wrangler kv namespace create SUBS
```

O comando mostra algo como `id = "0f2a…"`. Abre o ficheiro `wrangler.toml` num editor de texto e
substitui `PASTE_YOUR_KV_ID_HERE` por esse id. Guarda o ficheiro.

## 4. Gerar as chaves

```bash
npm run keys
```

Mostra três valores: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `APP_TOKEN`. Deixa o terminal aberto
(ou copia-os para um sítio seguro, por exemplo o gestor de palavras-passe do iPhone).

> O `APP_TOKEN` é o "código secreto" que vais colar na app. A `VAPID_PRIVATE_KEY` nunca sai do serviço.

## 5. Guardar os segredos no serviço

Corre cada comando; quando pedir, cola o valor correspondente e carrega Enter:

```bash
npx wrangler secret put VAPID_PUBLIC_KEY
```

```bash
npx wrangler secret put VAPID_PRIVATE_KEY
```

```bash
npx wrangler secret put APP_TOKEN
```

```bash
npx wrangler secret put VAPID_SUBJECT
```

Para o `VAPID_SUBJECT` escreve um contacto no formato `mailto:o-teu-email@exemplo.com` (a Apple
exige um contacto; não é partilhado com mais ninguém).

> Se o primeiro `secret put` perguntar se queres criar o Worker, responde **Y**.

## 6. Publicar

```bash
npx wrangler deploy
```

No fim aparece o endereço do serviço, por exemplo
`https://arranque-push.o-teu-nome.workers.dev`. Copia-o.

Para confirmar que está vivo, abre no browser `https://arranque-push.o-teu-nome.workers.dev/vapid`:
deve mostrar `{"publicKey":"…"}`.

## 7. Ligar a app

No iPhone, **com a app aberta pelo ícone do ecrã principal** (no Safari não funciona):

1. ⚙️ **Definições → 🔔 Lembretes**.
2. Escolhe os **dias** e a **hora**.
3. Em **Ligação ao serviço**, cola o endereço do passo 6 e o `APP_TOKEN` do passo 4.
4. **Ativar lembretes** → o iPhone pergunta se permites notificações → **Permitir**.
5. **Enviar teste** → deve chegar uma notificação "Teste do Arranque ✅" em poucos segundos.

Os lembretes chegam até ~5 minutos depois da hora marcada (o serviço verifica de 5 em 5 minutos).

---

## Problemas comuns

| Sintoma | O que fazer |
|---|---|
| "O código secreto não coincide" | O `APP_TOKEN` na app tem de ser igual ao do passo 5. Repete `npx wrangler secret put APP_TOKEN`. |
| "Não consegui contactar o serviço" | Confirma o endereço (começa por `https://`) e se `…/vapid` abre no browser. |
| "Notificações bloqueadas" | iPhone: Definições → Notificações → Arranque → Permitir notificações. |
| O teste chega mas os lembretes não | Confirma a hora/dias na app e que o `wrangler.toml` tem `crons = ["*/5 * * * *"]`; volta a correr `npx wrangler deploy`. |
| Mudaste o endereço da app | Altera `ALLOWED_ORIGIN` no `wrangler.toml` e `npx wrangler deploy`. |
| Apagaste a app do ecrã principal | A subscrição deixa de valer e é apagada sozinha; ao reinstalar, ativa os lembretes de novo. |

## Desligar tudo

Na app: **Lembretes → Desativar**. Para apagar o serviço da Cloudflare:

```bash
npx wrangler delete
```

## Como funciona (técnico)

- `src/webpush.ts` — cifra das mensagens (RFC 8291, aes128gcm) e autenticação VAPID (RFC 8292, ES256),
  só com WebCrypto, sem bibliotecas.
- `src/schedule.ts` — dias/hora no fuso do utilizador (`Intl`), janela de 15 min, um envio por dia e hora.
- `src/index.ts` — `GET /vapid`, `POST/DELETE /subscribe`, `POST /test` (protegidos pelo `APP_TOKEN`)
  e o `scheduled()` do Cron. Subscrições revogadas (404/410) são apagadas automaticamente.
- Testes: na raiz do projeto, `npm test` (inclui cifrar/decifrar como o iPhone e o fluxo completo).
