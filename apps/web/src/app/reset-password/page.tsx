'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Lock } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { apiFetch, ApiError } from '@/lib/api-client';
import { CorbelAuthShell } from '@/components/ui/corbel-ui';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        scope: 'public',
        body: JSON.stringify({ token, newPassword }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to reset password');
    } finally {
      setLoading(false);
    }
  }

  return done ? (
    <div className="text-center space-y-3 py-4">
      <CheckCircle2 className="h-10 w-10 text-(--cb-up) mx-auto" />
      <p className="font-bold">Password Updated</p>
      <p className="cb-muted text-sm">
        All older sessions have been revoked. You can now sign in.
      </p>
      <Link href="/login" className="cb-btn cb-btn-ink inline-flex">
        Go to Sign In
      </Link>
    </div>
  ) : (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="rounded-2xl bg-(--cb-down-soft) p-3 text-sm text-(--cb-down)">{error}</div>
      )}
      {!token && (
        <div className="rounded-2xl bg-(--cb-warn-soft) p-3 text-sm text-(--cb-warn)">
          Missing reset token in URL. Open the full link from your reset email.
        </div>
      )}
      <div>
        <label className="cb-muted block text-xs font-semibold mb-1.5">New Password</label>
        <div className="relative">
          <Lock className="cb-faint h-4 w-4 absolute left-3.5 top-3" />
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="cb-input pl-10"
          />
        </div>
      </div>
      <div>
        <label className="cb-muted block text-xs font-semibold mb-1.5">Confirm Password</label>
        <div className="relative">
          <Lock className="cb-faint h-4 w-4 absolute left-3.5 top-3" />
          <input
            type="password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="cb-input pl-10"
          />
        </div>
      </div>
      <button
        type="submit"
        disabled={loading || !token}
        className="cb-btn cb-btn-ink w-full disabled:opacity-60"
      >
        {loading ? 'Updating...' : 'Reset Password'}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <CorbelAuthShell
      title="Choose a New Password"
      subtitle="Use at least 8 characters with uppercase, lowercase, and numbers."
    >
      <Suspense fallback={<div className="p-4 text-center text-sm cb-muted">Loading...</div>}>
        <ResetPasswordForm />
      </Suspense>
    </CorbelAuthShell>
  );
}
