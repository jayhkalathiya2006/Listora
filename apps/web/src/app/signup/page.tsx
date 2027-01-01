'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, Lock, Mail, Phone, User } from 'lucide-react';
import { DEFAULT_BRAND_CONFIG } from '@listing/shared';
import { apiFetch, ApiError, setAccessToken } from '@/lib/api-client';
import { CorbelAuthShell } from '@/components/ui/corbel-ui';

export default function UserSignUpPage() {
  const router = useRouter();
  const appName = process.env.NEXT_PUBLIC_APP_NAME || DEFAULT_BRAND_CONFIG.appName;
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken: string }>('/auth/signup', {
        method: 'POST',
        scope: 'public',
        body: JSON.stringify({
          fullName,
          email,
          phone: phone.trim() || undefined,
          password,
        }),
      });
      setAccessToken('user', res.accessToken);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to register. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <CorbelAuthShell
      title={`Create your ${appName} account`}
      subtitle="Publish products across all your connected seller portals."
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
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="cb-muted block text-xs font-semibold mb-1.5">Full Name</label>
          <div className="relative">
            <User className="cb-faint h-4 w-4 absolute left-3.5 top-3" />
            <input
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Aarav Patel"
              className="cb-input pl-10"
            />
          </div>
        </div>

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
          <label className="cb-muted block text-xs font-semibold mb-1.5">Phone (Optional)</label>
          <div className="relative">
            <Phone className="cb-faint h-4 w-4 absolute left-3.5 top-3" />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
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
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 chars, upper, lower & number"
              className="cb-input pl-10"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="cb-btn cb-btn-ink w-full disabled:opacity-60"
        >
          {loading ? 'Creating account...' : 'Create Free Account'}
        </button>

        <p className="cb-muted text-center text-sm pt-1">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-(--cb-primary-ink) hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </CorbelAuthShell>
  );
}
