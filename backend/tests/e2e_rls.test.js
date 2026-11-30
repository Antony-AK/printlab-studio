import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createClient } from '@supabase/supabase-js';
import ws from 'ws';
import app from '../src/server.js';
import { env, isSupabaseConfigured } from '../src/config/env.js';

let server;
let baseUrl;

describe('Live Auth, RBAC & Supabase RLS Isolation', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('enforces public catalog access and blocks anonymous RLS access to private tables', async () => {
    if (!isSupabaseConfigured()) return;

    const anonClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      realtime: { transport: ws }
    });

    const { data: cats } = await anonClient.from('product_categories').select('id');
    assert.equal(cats?.length, 6, 'Public should read 6 product divisions');

    const { data: anonOrders } = await anonClient.from('orders').select('id');
    assert.equal(anonOrders?.length || 0, 0, 'Anonymous user must see 0 orders via RLS');

    const { data: anonProdFiles } = await anonClient.from('production_files').select('id');
    assert.equal(anonProdFiles?.length || 0, 0, 'Anonymous user must see 0 production_files via RLS');
  });

  it('authenticates customer & admin via API and enforces 403 RBAC + RLS', async () => {
    if (!isSupabaseConfigured()) return;

    const custLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: process.env.SEED_CUSTOMER_EMAIL || 'customer@digitalheroes.test',
        password: process.env.SEED_CUSTOMER_PASSWORD || 'Customer@2026!'
      })
    });
    assert.equal(custLogin.status, 200);
    const custBody = await custLogin.json();
    const custToken = custBody.data.session.access_token;
    assert.equal(custBody.data.user.role, 'customer');

    // Customer must be blocked from Admin endpoints with 403
    const adminRes = await fetch(`${baseUrl}/api/admin/production`, {
      headers: { Authorization: `Bearer ${custToken}` }
    });
    assert.equal(adminRes.status, 403);

    // Customer JWT against Supabase RLS must see 0 production_files
    const custRlsClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${custToken}` } },
      auth: { autoRefreshToken: false, persistSession: false },
      realtime: { transport: ws }
    });
    const { data: custProdFiles } = await custRlsClient.from('production_files').select('id');
    assert.equal(custProdFiles?.length || 0, 0, 'Customer must see 0 production_files via RLS');

    // Admin login succeeds and can access /api/admin/analytics/overview
    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: process.env.SEED_ADMIN_EMAIL || 'admin@digitalheroes.test',
        password: process.env.SEED_ADMIN_PASSWORD || 'Admin@2026!'
      })
    });
    assert.equal(adminLogin.status, 200);
    const adminBody = await adminLogin.json();
    const adminToken = adminBody.data.session.access_token;
    assert.equal(adminBody.data.user.role, 'admin');

    const overviewRes = await fetch(`${baseUrl}/api/admin/analytics/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(overviewRes.status, 200);
  });
});
