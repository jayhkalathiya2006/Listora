'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Lock, Mail, ShieldAlert } from 'lucide-react';
import { apiFetch, ApiError, setAccessToken } from '@/lib/api-client';
import { CorbelAuthShell } from '@/components/ui/corbel-ui';

export default function SuperAdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken: string }>('/admin/auth/login', {
        method: 'POST',
        scope: 'public',
        body: JSON.stringify({ email, password }),
      });
      setAccessToken('admin', res.accessToken);
      router.push('/admin/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Admin authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <CorbelAuthShell
      adminTone
      title="Super Admin Portal"
      subtitle="Restricted platform governance access. All sessions and actions are audit-logged."
      icon={<ShieldAlert className="h-6 w-6 text-amber-400" />}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-2xl bg-(--cb-down-soft) p-3.5 text-sm text-(--cb-down) flex gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="cb-muted block text-xs font-semibold mb-1.5">Admin Email</label>
          <div className="relative">
            <Mail className="cb-faint h-4 w-4 absolute left-3.5 top-3" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@platform.local"
              className="cb-input pl-10"
            />
          </div>
        </div>

        <div>
          <label className="cb-muted block text-xs font-semibold mb-1.5">Password</label>
          <div className="relative">
            <Lock className="cb-faint h-4 w-4 absolute left-3.5 top-3" />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="cb-input pl-10"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="cb-btn w-full bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 disabled:opacity-60 shadow-none"
        >
          {loading ? 'Verifying...' : 'Sign In as Super Admin'}
        </button>
      </form>
    </CorbelAuthShell>
  );
}
