import { Router } from 'express';
import { getSupabaseAdmin, getSupabaseAnon } from '../config/supabase.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { registerSchema, loginSchema } from '../validators/schemas.js';
import { sendNotification } from '../services/emailService.js';

const router = Router();

router.post('/register', asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body);
  const supabaseAdmin = getSupabaseAdmin();

  const { data: userData, error: createErr } = await supabaseAdmin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: input.fullName }
  });

  if (createErr) {
    throw new AppError(createErr.message, 400, 'REGISTRATION_FAILED');
  }

  await supabaseAdmin
    .from('profiles')
    .upsert({
      id: userData.user.id,
      email: input.email,
      full_name: input.fullName,
      phone: input.phone || null,
      company: input.company || null,
      role: 'customer'
    });

  // Sign in to return session token
  const supabaseAnon = getSupabaseAnon();
  const { data: signInData, error: signInErr } = await supabaseAnon.auth.signInWithPassword({
    email: input.email,
    password: input.password
  });

  if (signInErr) {
    throw new AppError(signInErr.message, 400, 'LOGIN_AFTER_REGISTER_FAILED');
  }

  await sendNotification({
    userId: userData.user.id,
    type: 'registration',
    recipient: input.email,
    subject: 'Welcome to Digital Heroes Web-to-Print',
    body: `Hello ${input.fullName},\n\nYour Digital Heroes account is active. You can now configure products, design artwork in our studio, and track production proofs.`
  });

  res.status(201).json({
    success: true,
    data: {
      user: {
        id: userData.user.id,
        email: input.email,
        full_name: input.fullName,
        role: 'customer'
      },
      session: {
        access_token: signInData.session.access_token,
        refresh_token: signInData.session.refresh_token,
        expires_at: signInData.session.expires_at
      }
    }
  });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const supabaseAnon = getSupabaseAnon();
  const supabaseAdmin = getSupabaseAdmin();

  const { data, error } = await supabaseAnon.auth.signInWithPassword({
    email: input.email,
    password: input.password
  });

  if (error || !data?.session) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('id, email, full_name, role, phone, company, shipping_address, status')
    .eq('id', data.user.id)
    .single();

  if (profile?.status === 'suspended') {
    throw new AppError('Account is suspended', 403, 'ACCOUNT_SUSPENDED');
  }

  res.json({
    success: true,
    data: {
      user: profile,
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at
      }
    }
  });
}));

router.post('/logout', requireAuth, asyncHandler(async (_req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  res.json({ success: true, data: req.user });
}));

router.patch('/me', requireAuth, asyncHandler(async (req, res) => {
  const { full_name, phone, company, shipping_address } = req.body;
  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update({
      ...(full_name ? { full_name } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(company !== undefined ? { company } : {}),
      ...(shipping_address !== undefined ? { shipping_address } : {})
    })
    .eq('id', req.user.id)
    .select()
    .single();

  if (error) throw new AppError(error.message, 400, 'PROFILE_UPDATE_FAILED');
  res.json({ success: true, data });
}));

export default router;
