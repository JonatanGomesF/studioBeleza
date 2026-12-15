import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

export const MASTER_EMAIL = 'jonatan.jc1919@gmail.com';
export const ACCESS_PRICE_BRL = 51;
export const SUBSCRIPTION_DURATION_DAYS = 30;
export const DEFAULT_TRIAL_DAYS = 3;

export function isMasterEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === MASTER_EMAIL;
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    'https://jibfxnipgedcqirkwclg.supabase.co'
  )
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!url || !serviceKey) {
    throw new Error(
      'Variáveis SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY não configuradas no servidor.'
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function requireAuthenticatedUser(
  req: VercelRequest,
  res: VercelResponse
): Promise<{ user: User; supabaseAdmin: SupabaseClient } | null> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!token) {
    res.status(401).json({ error: 'Token de autenticação não informado.' });
    return null;
  }

  let supabaseAdmin: SupabaseClient;
  try {
    supabaseAdmin = getSupabaseAdmin();
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Erro de configuração do servidor.',
    });
    return null;
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return null;
  }

  return { user: data.user, supabaseAdmin };
}
