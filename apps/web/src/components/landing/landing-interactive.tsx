'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Send } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import {
  formatAvailabilityBadge,
  STATIC_DEFAULT_PLANS,
  STATIC_MARKETPLACES,
  type PublicMarketplaceCard,
  type PublicPlanCard,
} from '@/lib/marketing-data';

interface LandingApiResponse {
  appName: string;
  marketplaces: Array<{
    code: string;
    displayName: string;
    apiAvailabilityStatus: string;
  }>;
  plans: PublicPlanCard[];
}

export function DynamicMarketplacesGrid() {
  const { data } = useQuery({
    queryKey: ['public-landing-data'],
    queryFn: () => apiFetch<LandingApiResponse>('/public/landing-data', { scope: 'public' }),
    staleTime: 60_000,
    retry: false,
  });

  const cards: PublicMarketplaceCard[] = data?.marketplaces?.length
    ? data.marketplaces.map((m) => {
        const matched = STATIC_MARKETPLACES.find((s) => s.code === m.code);
        return {
          code: (matched?.code || m.code) as PublicMarketplaceCard['code'],
          name: m.displayName,
          badge: formatAvailabilityBadge(m.apiAvailabilityStatus),
          keywordTag: matched?.keywordTag || `${m.displayName} Integration`,
          desc:
            matched?.desc ||
            `Official ${m.displayName} listing schema validation and seller connection support.`,
          capabilities: matched?.capabilities || [],
        };
      })
    : STATIC_MARKETPLACES;

  return (
    <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((mp) => (
        <article key={mp.name} className="cb-pane flex flex-col justify-between p-6">
          <div>
            <span className="inline-block rounded-full bg-(--cb-primary-soft) px-2.5 py-0.5 text-xs font-bold text-(--cb-primary-ink)">
              {mp.badge}
            </span>
            <h3 className="mt-4 text-lg font-bold">{mp.name}</h3>
            <p className="mt-1 text-xs font-semibold text-(--cb-primary-ink)">
              {mp.keywordTag}
            </p>
            <p className="cb-muted mt-2.5 text-sm leading-relaxed">{mp.desc}</p>
          </div>
          {mp.capabilities.length > 0 && (
            <ul className="mt-4 space-y-1.5 border-t border-(--cb-line) pt-3 text-xs cb-muted">
              {mp.capabilities.map((cap) => (
                <li key={cap} className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-(--cb-up)" aria-hidden="true" />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          )}
        </article>
      ))}
    </div>
  );
}

export function DynamicPlansGrid() {
  const { data } = useQuery({
    queryKey: ['public-landing-data'],
    queryFn: () => apiFetch<LandingApiResponse>('/public/landing-data', { scope: 'public' }),
    staleTime: 60_000,
    retry: false,
  });

  const plans = data?.plans?.length ? data.plans : STATIC_DEFAULT_PLANS;

  return (
    <div className="lg:col-span-7 grid gap-5 sm:grid-cols-2">
      {plans.map((plan) => (
        <article
          key={plan.id}
          className={
            plan.isFreePlan
              ? 'cb-ocean p-6 flex flex-col justify-between'
              : 'cb-pane p-6 flex flex-col justify-between'
          }
        >
          <div>
            <span className="inline-block rounded-full bg-(--cb-well) px-3 py-1 text-xs font-bold">
              {plan.billingCycle}
            </span>
            <h3 className="mt-4 text-xl font-bold">{plan.name}</h3>
            <p className="mt-2 text-3xl font-extrabold">
              {plan.currency} {plan.priceAmount.toFixed(0)}
            </p>
            <p className="cb-muted mt-2 text-xs leading-relaxed">
              {plan.description || 'Multi-platform listing & seller management access.'}
            </p>
          </div>
          <Link href="/signup" className="cb-btn cb-btn-ink mt-6 w-full">
            {plan.isFreePlan ? 'Start Free Now' : 'Get Started'}
          </Link>
        </article>
      ))}
    </div>
  );
}

export function PublicContactForm() {
  const [contactSent, setContactSent] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');

  const contactMutation = useMutation({
    mutationFn: () =>
      apiFetch('/public/contact', {
        method: 'POST',
        scope: 'public',
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          message: contactMessage,
        }),
      }),
    onSuccess: () => {
      setContactSent(true);
      setContactName('');
      setContactEmail('');
      setContactMessage('');
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        contactMutation.mutate();
      }}
      className="rounded-2xl bg-black/20 p-6 space-y-4 backdrop-blur-md"
    >
      {contactSent ? (
        <div className="py-8 text-center space-y-2">
          <CheckCircle2 className="h-10 w-10 text-(--cb-up) mx-auto" aria-hidden="true" />
          <p className="font-bold text-lg">Inquiry Received</p>
          <p className="cb-muted text-sm">
            For account-specific assistance, please sign in and open a support ticket.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="contact-name" className="sr-only">
                Your Name
              </label>
              <input
                id="contact-name"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Your Name"
                className="cb-input"
              />
            </div>
            <div>
              <label htmlFor="contact-email" className="sr-only">
                Business Email
              </label>
              <input
                id="contact-email"
                required
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="Business Email"
                className="cb-input"
              />
            </div>
          </div>
          <div>
            <label htmlFor="contact-message" className="sr-only">
              Inquiry Message
            </label>
            <textarea
              id="contact-message"
              required
              minLength={5}
              rows={3}
              value={contactMessage}
              onChange={(e) => setContactMessage(e.target.value)}
              placeholder="Tell us which marketplaces you sell on and how we can help..."
              className="cb-input py-2.5 h-auto min-h-24"
            />
          </div>
          {contactMutation.isError && (
            <p className="rounded-xl bg-(--cb-down-soft) px-3.5 py-2 text-xs font-semibold text-(--cb-down)">
              {contactMutation.error instanceof Error
                ? contactMutation.error.message
                : 'Unable to send inquiry. Please verify your inputs and try again.'}
            </p>
          )}
          <button
            type="submit"
            disabled={contactMutation.isPending}
            className="cb-btn cb-btn-ink w-full disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />{' '}
            {contactMutation.isPending ? 'Sending...' : 'Send Inquiry'}
          </button>
        </>
      )}
    </form>
  );
}
