# Estúdio Ramalho — Beleza & Estética

Aplicação web completa, responsiva (mobile-first), para vitrine de serviços, agendamento com cálculo automático de sinal (25%) via WhatsApp, painel administrativo do estúdio, sistema de assinatura Pix (Mercado Pago) e **Painel Master**.

## Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend & Banco de Dados:** Supabase (Auth + Postgres + RLS)
- **Pagamentos & Rotas Administrativas:** Vercel Serverless Functions (`/api/create-pix`, `/api/check-pix`, `/api/admin-subscriptions`) + Mercado Pago Pix

## Configuração Rápida

### 1. Instalar dependências
```bash
npm install
```

### 2. Banco de Dados (Supabase)
1. Crie um projeto no [Supabase](https://supabase.com).
2. Abra o **SQL Editor** e execute o arquivo completo [`supabase/schema.sql`](./supabase/schema.sql).
   - Ele cria as tabelas `services`, `appointments`, `studio_settings` e `subscriptions`.
   - Configura todas as políticas de **RLS** e o trigger automático de novos usuários (`handle_new_user_subscription`).
   - Popula automaticamente os **14 serviços iniciais** e as configurações padrão do estúdio.

### 3. Variáveis de Ambiente
Copie `.env.example` para `.env` (e configure as mesmas variáveis na Vercel):
```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica

SUPABASE_URL=https://SEU-PROJETO.supabase.co
SUPABASE_SERVICE_ROLE_KEY=sua-chave-service-role-secreta
MERCADOPAGO_ACCESS_TOKEN=APP_USR-seu-token-mercado-pago
```

> **Modo Preview Local:** Caso ainda não tenha configurado o `.env` do Supabase, a aplicação funciona automaticamente em modo preview com persistência em `localStorage`, permitindo testar a Vitrine, o Painel do Estúdio, a tela de Paywall Pix e o Painel Master imediatamente.

### 4. Rodar localmente
```bash
npm run dev
```

### 5. Build de produção / Deploy (Vercel)
```bash
npm run build
```
O arquivo `vercel.json` já está configurado para servir a SPA React junto com as rotas `/api/*`.
