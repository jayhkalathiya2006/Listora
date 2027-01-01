'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, Lock, Mail } from 'lucide-react';
import { DEFAULT_BRAND_CONFIG } from '@listing/shared';
import { apiFetch, ApiError, setAccessToken } from '@/lib/api-client';
import { CorbelAuthShell } from '@/components/ui/corbel-ui';

export default function UserLoginPage() {
  const router = useRouter();
  const appName = process.env.NEXT_PUBLIC_APP_NAME || DEFAULT_BRAND_CONFIG.appName;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<{ message: string; reason?: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken: string }>('/auth/login', {
        method: 'POST',
        scope: 'public',
        body: JSON.stringify({ email, password }),
      });
      setAccessToken('user', res.accessToken);
      router.push('/dashboard');
    } catch (err) {
      if (err instanceof ApiError) {
        const data = err.data as { message?: string; reason?: string } | undefined;
        setError({
          message: err.message,
          reason: data?.reason,
        });
      } else {
        setError({ message: 'Unable to sign in. Please try again.' });
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <CorbelAuthShell
      title={`Sign in to ${appName}`}
      subtitle="Access your seller dashboard, products, and connected stores."
      topLink={
        <Link
          href="/"
          className="cb-muted inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to home
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-2xl bg-(--cb-down-soft) p-3.5 text-sm text-(--cb-down) flex gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{error.message}</p>
              {error.reason && <p className="mt-1 text-xs">Reason: {error.reason}</p>}
            </div>
          </div>
        )}

        <div>
          <label className="cb-muted block text-xs font-semibold mb-1.5">Email Address</label>
          <div className="relative">
            <Mail className="cb-faint h-4 w-4 absolute left-3.5 top-3" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@store.com"
              className="cb-input pl-10"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="cb-muted block text-xs font-semibold">Password</label>
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-(--cb-primary-ink) hover:underline"
            >
              Forgot password?
            </Link>
          </div>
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
          className="cb-btn cb-btn-ink w-full disabled:opacity-60"
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </button>

        <p className="cb-muted text-center text-sm pt-1">
          New seller?{' '}
          <Link href="/signup" className="font-semibold text-(--cb-primary-ink) hover:underline">
            Create an account
          </Link>
        </p>
      </form>
    </CorbelAuthShell>
  );
}
