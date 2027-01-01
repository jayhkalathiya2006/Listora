'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Bell, CheckCircle2, KeyRound, LogOut, Palette, Shield, Trash2, User } from 'lucide-react';
import { UserShell } from '@/components/layouts/user-shell';
import { apiFetch, ApiError, setAccessToken } from '@/lib/api-client';
import {
  CorbelPalettePicker,
  CorbelSegmented,
  CorbelSwitch,
  useCorbelAppearance,
  type CorbelTheme,
} from '@/components/ui/corbel-ui';

interface SettingsResponse {
  profile: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    status: string;
  };
  preferences: {
    listingAlerts: boolean;
    accountConnectionAlerts: boolean;
    planExpiryAlerts: boolean;
    paymentAlerts: boolean;
    supportReplyAlerts: boolean;
    platformUpdates: boolean;
    emailEnabled: boolean;
  } | null;
  activeSessions: Array<{
    id: string;
    ipAddress: string | null;
    userAgent: string | null;
    createdAt: string;
    expiresAt: string;
  }>;
}

export default function UserSettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { theme, palette, setPalette, setThemeTo } = useCorbelAppearance();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [prefs, setPrefs] = useState({
    listingAlerts: true,
    accountConnectionAlerts: true,
    planExpiryAlerts: true,
    paymentAlerts: true,
    supportReplyAlerts: true,
    platformUpdates: true,
    emailEnabled: true,
  });
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['user-settings'],
    queryFn: () => apiFetch<SettingsResponse>('/users/settings', { scope: 'user' }),
  });

  useEffect(() => {
    if (!data) return;
    setFullName(data.profile.fullName);
    setPhone(data.profile.phone || '');
    if (data.preferences) {
      setPrefs({
        listingAlerts: data.preferences.listingAlerts,
        accountConnectionAlerts: data.preferences.accountConnectionAlerts,
        planExpiryAlerts: data.preferences.planExpiryAlerts,
        paymentAlerts: data.preferences.paymentAlerts,
        supportReplyAlerts: data.preferences.supportReplyAlerts,
        platformUpdates: data.preferences.platformUpdates,
        emailEnabled: data.preferences.emailEnabled,
      });
    }
  }, [data]);

  const profileMutation = useMutation({
    mutationFn: () =>
      apiFetch('/users/profile', {
        method: 'PATCH',
        scope: 'user',
        body: JSON.stringify({ fullName, phone: phone.trim() || null }),
      }),
    onSuccess: () => {
      setFeedback({ type: 'ok', text: 'Profile updated successfully.' });
      queryClient.invalidateQueries({ queryKey: ['user-settings'] });
      queryClient.invalidateQueries({ queryKey: ['auth-me'] });
    },
    onError: (err) =>
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Update failed' }),
  });

  const passwordMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/users/change-password', {
        method: 'POST',
        scope: 'user',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: (res) => {
      setCurrentPassword('');
      setNewPassword('');
      setFeedback({ type: 'ok', text: res.message });
      queryClient.invalidateQueries({ queryKey: ['user-settings'] });
    },
    onError: (err) =>
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Password change failed',
      }),
  });

  const prefsMutation = useMutation({
    mutationFn: (nextPrefs: typeof prefs) =>
      apiFetch('/users/notification-preferences', {
        method: 'PATCH',
        scope: 'user',
        body: JSON.stringify(nextPrefs),
      }),
    onSuccess: () => {
      setFeedback({ type: 'ok', text: 'Notification preferences saved.' });
      queryClient.invalidateQueries({ queryKey: ['user-settings'] });
    },
    onError: (err) => {
      if (data?.preferences) setPrefs({ ...data.preferences });
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to save notification preferences.',
      });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) =>
      apiFetch(`/users/sessions/${sessionId}`, { method: 'DELETE', scope: 'user' }),
    onSuccess: () => {
      setFeedback({ type: 'ok', text: 'Session revoked.' });
      queryClient.invalidateQueries({ queryKey: ['user-settings'] });
    },
    onError: (err) =>
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to revoke session.',
      }),
  });

  async function handleLogout() {
    await apiFetch('/auth/logout', { method: 'POST', scope: 'user' }).catch(() => undefined);
    setAccessToken('user', null);
    queryClient.clear();
    router.push('/login');
  }

  return (
    <UserShell
      title="User Settings & Security"
      subtitle="Manage your personal profile, appearance theme, password, notification preferences, and active sessions."
    >
      <div className="space-y-5 max-w-4xl">
        {feedback && (
          <div
            className={`sticky top-2 z-20 rounded-xl border px-4 py-3 text-sm flex items-center gap-2 shadow-sm ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Corbel Panel Appearance (Theme + 4 Palettes) */}
        <section className="cb-pane p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Palette className="h-4 w-4 text-(--cb-primary)" /> Workspace Appearance
            </h2>
            <p className="cb-faint text-xs mt-0.5">
              Applies immediately across the Seller Panel on this device.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">Theme</p>
              <p className="cb-faint text-xs">Switch between Light glass and Dark evening mode.</p>
            </div>
            <CorbelSegmented<CorbelTheme>
              label="Theme"
              items={[
                { id: 'light', label: 'Light' },
                { id: 'dark', label: 'Dark' },
              ]}
              value={theme}
              onChange={(next) =>
                setThemeTo(next, document.activeElement instanceof HTMLElement ? document.activeElement : null)
              }
            />
          </div>
          <div className="border-t border-(--cb-line) pt-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">Palette</p>
              <p className="cb-faint text-xs">Choose Mono, Pastel, Ocean, or Sage surface tones.</p>
            </div>
            <CorbelPalettePicker value={palette} onChange={setPalette} />
          </div>
        </section>

        {/* Personal Profile */}
        <section className="cb-pane p-6 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2">
            <User className="h-4 w-4 text-(--cb-primary)" /> Personal Profile
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold cb-muted mb-1">Full Name</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="cb-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold cb-muted mb-1">Email (Account ID)</label>
              <input
                disabled
                value={data?.profile.email || ''}
                className="cb-input opacity-70"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold cb-muted mb-1">Phone Number</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="cb-input"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={isLoading || fullName.trim().length < 2 || profileMutation.isPending}
            onClick={() => profileMutation.mutate()}
            className="cb-btn cb-btn-ink cb-btn-sm disabled:opacity-50"
          >
            {profileMutation.isPending ? 'Saving...' : 'Save Profile'}
          </button>
        </section>

        {/* Change Password */}
        <section className="cb-pane p-6 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-(--cb-primary)" /> Change Password
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold cb-muted mb-1">Current Password</label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="cb-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold cb-muted mb-1">New Password</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, upper, lower & number"
                className="cb-input"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={!currentPassword || !newPassword || passwordMutation.isPending}
            onClick={() => passwordMutation.mutate()}
            className="cb-btn cb-btn-ink cb-btn-sm disabled:opacity-50"
          >
            Update Password
          </button>
        </section>

        {/* Notification Preferences */}
        <section className="cb-pane p-6 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Bell className="h-4 w-4 text-(--cb-primary)" /> Notification Preferences
          </h2>
          <div className="grid gap-3.5 sm:grid-cols-2">
            {[
              { key: 'listingAlerts', label: 'Listing Success & Failure Alerts' },
              { key: 'accountConnectionAlerts', label: 'Seller Account Reauthorization Alerts' },
              { key: 'planExpiryAlerts', label: 'Plan Expiry Reminders' },
              { key: 'paymentAlerts', label: 'Payment & Refund Updates' },
              { key: 'supportReplyAlerts', label: 'Support Ticket Replies' },
              { key: 'platformUpdates', label: 'Important Platform Updates' },
              { key: 'emailEnabled', label: 'Email Notifications Enabled' },
            ].map((item) => {
              const k = item.key as keyof typeof prefs;
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 rounded-[14px] bg-(--cb-surface-2) px-3.5 py-2.5"
                >
                  <span className="text-xs sm:text-sm font-medium">{item.label}</span>
                  <CorbelSwitch
                    on={prefs[k]}
                    label={item.label}
                    onChange={(checked) => {
                      const next = { ...prefs, [k]: checked };
                      setPrefs(next);
                      prefsMutation.mutate(next);
                    }}
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* Security & Active Sessions */}
        <section className="cb-pane p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Shield className="h-4 w-4 text-(--cb-primary)" /> Account Security &amp; Active Sessions
            </h2>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <LogOut className="h-3.5 w-3.5" /> Log Out
            </button>
          </div>

          <div className="divide-y divide-(--cb-line)">
            {(data?.activeSessions || []).map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold">{s.userAgent || 'Browser Session'}</p>
                  <p className="cb-faint">
                    IP: {s.ipAddress || 'Unknown'} • Started: {new Date(s.createdAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => revokeMutation.mutate(s.id)}
                  className="inline-flex items-center gap-1 rounded-full border border-(--cb-line-2) px-3 py-1 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3 w-3" /> Revoke
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </UserShell>
  );
}
