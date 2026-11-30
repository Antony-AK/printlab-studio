import { getSupabaseAdmin, getSupabaseAnon } from '../config/supabase.js';
import { AppError } from '../utils/errors.js';

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim();
}

export async function requireAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    const supabaseAnon = getSupabaseAnon();
    const { data, error } = await supabaseAnon.auth.getUser(token);
    if (error || !data?.user) {
      throw new AppError('Invalid or expired authentication token', 401, 'INVALID_TOKEN');
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data: profile, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('id, email, full_name, role, phone, company, shipping_address, status')
      .eq('id', data.user.id)
      .single();

    if (profileErr || !profile) {
      throw new AppError('User profile not found', 403, 'PROFILE_NOT_FOUND');
    }

    if (profile.status !== 'active') {
      throw new AppError('Account is suspended', 403, 'ACCOUNT_SUSPENDED');
    }

    req.user = profile;
    req.accessToken = token;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError('Forbidden: insufficient permissions', 403, 'FORBIDDEN'));
    }
    return next();
  };
}

export const requireAdmin = requireRole('admin');
