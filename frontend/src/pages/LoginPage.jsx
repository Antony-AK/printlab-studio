import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const loginSchema = z.object({
  email: z.string().email('Valid email required'),
  password: z.string().min(1, 'Password required')
});

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema)
  });

  const onSubmit = async (data) => {
    setError('');
    try {
      const profile = await login(data.email, data.password);
      const from = location.state?.from?.pathname;
      if (from) navigate(from, { replace: true });
      else navigate(profile.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Sign in failed');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="card-industrial p-8">
        <div className="w-10 h-10 bg-ink text-amber-500 flex items-center justify-center rounded-sm mb-5">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="text-2xl font-display font-bold mb-1">Sign In to Digital Heroes</h1>
        <p className="text-sm text-zinc-600 mb-6">Access your saved artwork, proofs, and production orders.</p>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-300 text-red-800 text-xs rounded-sm">{error}</div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="label-industrial">Email Address</label>
            <input type="email" {...register('email')} className="input-industrial" placeholder="you@company.com" />
            {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
          </div>

          <div>
            <label className="label-industrial">Password</label>
            <input type="password" {...register('password')} className="input-industrial" placeholder="••••••••" />
            {errors.password && <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>}
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
            {isSubmitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <p className="text-xs text-zinc-600 mt-6 text-center">
          New to Digital Heroes? <Link to="/register" className="text-amber-600 font-medium hover:underline">Create an account</Link>
        </p>
      </div>
    </div>
  );
}
