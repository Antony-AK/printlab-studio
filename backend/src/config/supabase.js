
import { createClient } from '@supabase/supabase-js';
import ws from 'ws';
import { env, isSupabaseConfigured } from './env.js';

let supabaseAdmin = null;
let supabaseAnon = null;

if (isSupabaseConfigured()) {
  supabaseAdmin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    },
    realtime: {
      transport: ws
    }
  });

  supabaseAnon = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    },
    realtime: {
      transport: ws
    }
  });
}

export function getSupabaseAdmin() {
  if (!supabaseAdmin) {
    const err = new Error('Supabase is not configured. Please set SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY.');
    err.statusCode = 503;
    err.code = 'SUPABASE_NOT_CONFIGURED';
    throw err;
  }
  return supabaseAdmin;
}

export function getSupabaseAnon() {
  if (!supabaseAnon) {
    const err = new Error('Supabase is not configured. Please set SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY.');
    err.statusCode = 503;
    err.code = 'SUPABASE_NOT_CONFIGURED';
    throw err;
  }
  return supabaseAnon;
}
