'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api-client';
import { CorbelAuthShell } from '@/components/ui/corbel-ui';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch('/auth/forgot-password', {
        method: 'POST',
        scope: 'public',
        body: JSON.stringify({ email }),
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <CorbelAuthShell
      title="Forgot Password"
      subtitle="Enter your email address and we will send a secure reset link."
      topLink={
        <Link
          href="/login"
          className="cb-muted inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>
      }
    >
      {submitted ? (
        <div className="text-center space-y-3 py-4">
          <CheckCircle2 className="h-10 w-10 text-(--cb-up) mx-auto" />
          <p className="font-bold">Check your inbox</p>
          <p className="cb-muted text-sm">
            If an account matches <span className="font-semibold">{email}</span>, a password reset
            link has been sent.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-2xl bg-(--cb-down-soft) p-3 text-sm text-(--cb-down)">
              {error}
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
                className="cb-input pl-10"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="cb-btn cb-btn-ink w-full disabled:opacity-60"
          >
            {loading ? 'Sending link...' : 'Send Reset Link'}
          </button>
        </form>
      )}
    </CorbelAuthShell>
  );
}
