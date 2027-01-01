'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Save, Upload } from 'lucide-react';
import { DEFAULT_BRAND_CONFIG } from '@listing/shared';
import { UserShell } from '@/components/layouts/user-shell';
import { apiFetch, ApiError } from '@/lib/api-client';
import { localFirstStore } from '@/lib/local-store';

interface BrandingResponse {
  companyName: string;
  description: string | null;
  businessEmail: string | null;
  contactNumber: string | null;
  websiteUrl: string | null;
  detectedPrimaryHex: string | null;
  detectedSecondaryHex: string | null;
  primaryColorHex: string;
  secondaryColorHex: string;
  isCustomTheme: boolean;
  logoDataUrl: string | null;
}

export default function CompanyBrandingPage() {
  const queryClient = useQueryClient();
  const [companyName, setCompanyName] = useState('');
  const [description, setDescription] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [primaryHex, setPrimaryHex] = useState<string>(DEFAULT_BRAND_CONFIG.primaryColorHex);
  const [secondaryHex, setSecondaryHex] = useState<string>(DEFAULT_BRAND_CONFIG.secondaryColorHex);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const { data } = useQuery({
    queryKey: ['branding'],
    queryFn: () => apiFetch<BrandingResponse>('/branding', { scope: 'user' }),
  });

  useEffect(() => {
    if (!data) return;
    setCompanyName(data.companyName || '');
    setDescription(data.description || '');
    setBusinessEmail(data.businessEmail || '');
    setContactNumber(data.contactNumber || '');
    setWebsiteUrl(data.websiteUrl || '');
    setPrimaryHex(data.primaryColorHex || DEFAULT_BRAND_CONFIG.primaryColorHex);
    setSecondaryHex(data.secondaryColorHex || DEFAULT_BRAND_CONFIG.secondaryColorHex);
    setLogoDataUrl(data.logoDataUrl);
  }, [data]);

  async function syncLocalCache(res: BrandingResponse) {
    try {
      const me = await apiFetch<{ id: string }>('/auth/me', { scope: 'user' });
      await localFirstStore.saveBrandingCache({
        userId: me.id,
        companyName: res.companyName,
        primaryColorHex: res.primaryColorHex,
        secondaryColorHex: res.secondaryColorHex,
        logoDataUrl: res.logoDataUrl || undefined,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // Ignore IndexedDB error
    }
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<BrandingResponse>('/branding', {
        method: 'PUT',
        scope: 'user',
        body: JSON.stringify({
          companyName: companyName || 'My Company',
          description: description || undefined,
          businessEmail: businessEmail || undefined,
          contactNumber: contactNumber || undefined,
          websiteUrl: websiteUrl || undefined,
          primaryColorHex: primaryHex,
          secondaryColorHex: secondaryHex,
          isCustomTheme: true,
        }),
      }),
    onSuccess: async (res) => {
      await syncLocalCache(res);
      queryClient.invalidateQueries({ queryKey: ['branding'] });
      setMessage({ type: 'ok', text: 'Company profile and custom theme saved to your panel.' });
    },
    onError: (err) => {
      setMessage({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to save branding.' });
    },
  });

  const uploadLogoMutation = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append('logo', file);
      return apiFetch<BrandingResponse>('/branding/logo', {
        method: 'POST',
        scope: 'user',
        body: form,
      });
    },
    onSuccess: async (res) => {
      setLogoDataUrl(res.logoDataUrl);
      await syncLocalCache(res);
      queryClient.invalidateQueries({ queryKey: ['branding'] });
      setMessage({
        type: 'ok',
        text: 'Company logo uploaded. Panel colors remain unchanged.',
      });
    },
    onError: (err) => {
      setMessage({ type: 'err', text: err instanceof ApiError ? err.message : 'Logo upload failed.' });
    },
  });

  const validHex = (val: string) => /^#[0-9A-Fa-f]{6}$/.test(val);

  return (
    <UserShell
      title="Company Profile & Dynamic Branding"
      subtitle="Upload your company logo and maintain your workspace identity without changing panel colors."
      brandingOverride={{
        companyName: companyName || undefined,
        primaryColorHex: validHex(primaryHex) ? primaryHex : DEFAULT_BRAND_CONFIG.primaryColorHex,
        secondaryColorHex: validHex(secondaryHex) ? secondaryHex : DEFAULT_BRAND_CONFIG.secondaryColorHex,
        logoUrl: logoDataUrl || undefined,
      }}
    >
      <div className="space-y-6">
        {message && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2 ${
              message.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {message.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Company Info + Logo + Colors Form */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900">Company Information</h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
                  <input
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Acme Retail Pvt Ltd"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Business Email</label>
                  <input
                    type="email"
                    value={businessEmail}
                    onChange={(e) => setBusinessEmail(e.target.value)}
                    placeholder="sales@company.com"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Number</label>
                  <input
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Website URL</label>
                  <input
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://yourstore.com"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief description of your retail brand..."
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Company Logo Upload (does not alter panel theme colors) */}
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
                {logoDataUrl ? (
                  <img
                    src={logoDataUrl}
                    alt="Uploaded Company Logo"
                    className="h-16 w-16 rounded-xl border border-slate-200 bg-white object-contain p-1"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-slate-200 text-slate-500 text-xs">
                    No Logo
                  </div>
                )}
                <div className="flex-1 min-w-50 space-y-1">
                  <p className="text-sm font-semibold text-slate-800">Company Logo</p>
                  <p className="text-xs text-slate-500">
                    PNG, JPEG, WEBP, or SVG (max 5 MB). Your logo is shown in the header without changing panel colors.
                  </p>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadLogoMutation.isPending ? 'Uploading...' : 'Upload Logo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) uploadLogoMutation.mutate(file);
                    }}
                  />
                </label>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={() => saveMutation.mutate()}
                  className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-50"
                  style={{ backgroundColor: validHex(primaryHex) ? primaryHex : DEFAULT_BRAND_CONFIG.primaryColorHex }}
                >
                  <Save className="h-4 w-4" />
                  {saveMutation.isPending ? 'Saving...' : 'Save Branding'}
                </button>
              </div>
            </div>
          </div>

          {/* Live Theme Preview Panel */}
          <div className="lg:col-span-5">
            <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">Live Theme Preview</h3>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  Tenant Isolated
                </span>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div
                  className="flex items-center justify-between px-4 py-3 text-white"
                  style={{ backgroundColor: validHex(secondaryHex) ? secondaryHex : DEFAULT_BRAND_CONFIG.secondaryColorHex }}
                >
                  <div className="flex items-center gap-2">
                    {logoDataUrl ? (
                      <img src={logoDataUrl} alt="Preview" className="h-6 w-6 rounded bg-white object-contain" />
                    ) : (
                      <div
                        className="h-6 w-6 rounded"
                        style={{ backgroundColor: validHex(primaryHex) ? primaryHex : DEFAULT_BRAND_CONFIG.primaryColorHex }}
                      />
                    )}
                    <span className="text-sm font-bold">{companyName || 'Your Brand Workspace'}</span>
                  </div>
                  <span
                    className="rounded-md px-2 py-0.5 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: validHex(primaryHex) ? primaryHex : DEFAULT_BRAND_CONFIG.primaryColorHex }}
                  >
                    Active
                  </span>
                </div>
                <div className="bg-slate-50 p-4 space-y-3">
                  <div className="rounded-lg bg-white border border-slate-200 p-3">
                    <p className="text-xs text-slate-500">Sample Product Action</p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">Publish Selected Listings</p>
                    <button
                      type="button"
                      className="mt-3 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white"
                      style={{ backgroundColor: validHex(primaryHex) ? primaryHex : DEFAULT_BRAND_CONFIG.primaryColorHex }}
                    >
                      Primary Button Style
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                Notice how the workspace header logo and company name update live while preserving your panel colors. Other
                sellers and the Super Admin panel remain completely unaffected.
              </p>
            </div>
          </div>
        </div>
      </div>
    </UserShell>
  );
}
