import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const registerSchema = z.object({
  fullName: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  phone: z.string().optional(),
  company: z.string().optional()
});

export default function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(registerSchema)
  });

  const onSubmit = async (data) => {
    setError('');
    try {
      await registerUser(data);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Registration failed');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="card-industrial p-8">
        <div className="w-10 h-10 bg-ink text-amber-500 flex items-center justify-center rounded-sm mb-5">
          <UserPlus className="w-5 h-5" />
        </div>
        <h1 className="text-2xl font-display font-bold mb-1">Create Customer Account</h1>
        <p className="text-sm text-zinc-600 mb-6">Save designs, approve digital proofs, and manage bulk CSV print runs.</p>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-300 text-red-800 text-xs rounded-sm">{error}</div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="label-industrial">Full Name</label>
            <input {...register('fullName')} className="input-industrial" placeholder="Aarav Sharma" />
            {errors.fullName && <p className="text-xs text-red-600 mt-1">{errors.fullName.message}</p>}
          </div>

          <div>
            <label className="label-industrial">Email Address</label>
            <input type="email" {...register('email')} className="input-industrial" placeholder="aarav@company.com" />
            {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
          </div>

          <div>
            <label className="label-industrial">Password</label>
            <input type="password" {...register('password')} className="input-industrial" placeholder="Min. 8 characters" />
            {errors.password && <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-industrial">Phone (Optional)</label>
              <input {...register('phone')} className="input-industrial" />
            </div>
            <div>
              <label className="label-industrial">Company (Optional)</label>
              <input {...register('company')} className="input-industrial" />
            </div>
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
            {isSubmitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p className="text-xs text-zinc-600 mt-6 text-center">
          Already registered? <Link to="/login" className="text-amber-600 font-medium hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
