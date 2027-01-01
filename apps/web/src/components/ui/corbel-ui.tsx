'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from 'motion/react';
import { ArrowUp, Check, Info, Moon, Sun, X } from 'lucide-react';

export type CorbelPalette = 'mono' | 'pastel' | 'ocean' | 'sage';
export type CorbelTheme = 'light' | 'dark';

export const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1];
export const BACK: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const CALM: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const PALETTE_OPTS: { id: CorbelPalette; label: string; sw: string[] }[] = [
  { id: 'mono', label: 'Mono', sw: ['#121212', '#ffffff', '#e2e2de', '#a6a6a1'] },
  { id: 'pastel', label: 'Pastel', sw: ['#a9d2f1', '#a7e1ca', '#f1e08f', '#f6b4a3'] },
  { id: 'ocean', label: 'Ocean', sw: ['#173f5f', '#9fcbef', '#9fdce0', '#8fc6d6'] },
  { id: 'sage', label: 'Sage', sw: ['#234a3a', '#bfe0c4', '#ece2a8', '#e9c9a7'] },
];

export const formatNum = (n: number) => Math.round(n).toLocaleString('en-US');

export function initialsOf(name: string): string {
  const letters = name
    .replace(/&/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
  return letters || 'SL';
}

interface CorbelAppearanceCtx {
  theme: CorbelTheme;
  palette: CorbelPalette;
  setPalette: (p: CorbelPalette) => void;
  setThemeTo: (next: CorbelTheme, triggerEl?: HTMLElement | null) => void;
  toggleTheme: (triggerEl?: HTMLElement | null) => void;
}

const AppearanceContext = createContext<CorbelAppearanceCtx>({
  theme: 'light',
  palette: 'pastel',
  setPalette: () => undefined,
  setThemeTo: () => undefined,
  toggleTheme: () => undefined,
});

const THEME_STORAGE_KEY = 'listing_corbel_theme';
const PALETTE_STORAGE_KEY = 'listing_corbel_palette';

export function CorbelAppearanceProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<CorbelTheme>('light');
  const [palette, setPaletteState] = useState<CorbelPalette>('pastel');

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === 'light' || savedTheme === 'dark') setTheme(savedTheme);
      const savedPalette = localStorage.getItem(PALETTE_STORAGE_KEY);
      if (
        savedPalette === 'mono' ||
        savedPalette === 'pastel' ||
        savedPalette === 'ocean' ||
        savedPalette === 'sage'
      ) {
        setPaletteState(savedPalette);
      }
    } catch {
      // ignore storage restrictions
    }
  }, []);

  const setPalette = useCallback((p: CorbelPalette) => {
    setPaletteState(p);
    try {
      localStorage.setItem(PALETTE_STORAGE_KEY, p);
    } catch {
      // ignore
    }
  }, []);

  const setThemeTo = useCallback(
    (next: CorbelTheme, triggerEl?: HTMLElement | null) => {
      if (next === theme) return;
      const persist = () => {
        setTheme(next);
        try {
          localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
          // ignore
        }
      };
      const reduceMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };
      if (!doc.startViewTransition || reduceMotion || !triggerEl) {
        persist();
        return;
      }
      const r = triggerEl.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const end = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );
      doc
        .startViewTransition(persist)
        .ready.then(() => {
          document.documentElement.animate(
            {
              clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`],
            },
            {
              duration: 620,
              easing: 'cubic-bezier(.65,0,.35,1)',
              pseudoElement: '::view-transition-new(root)',
            },
          );
        })
        .catch(() => undefined);
    },
    [theme],
  );

  const toggleTheme = useCallback(
    (triggerEl?: HTMLElement | null) => setThemeTo(theme === 'dark' ? 'light' : 'dark', triggerEl),
    [theme, setThemeTo],
  );

  return (
    <AppearanceContext.Provider value={{ theme, palette, setPalette, setThemeTo, toggleTheme }}>
      {children}
    </AppearanceContext.Provider>
  );
}

export function useCorbelAppearance() {
  return useContext(AppearanceContext);
}

export function CorbelLogo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      {/* Vertical left facets */}
      <path d="M14 53L14 21L21 16.5L21 43.5Z" fill="currentColor" />
      <path d="M15.5 52L18.5 14.5L29 8L29 36Z" fill="#2E94AE" />
      <path d="M16 53L25 22L29 18L29 44Z" fill="currentColor" opacity="0.92" />
      {/* Rightward fanning base facets */}
      <path d="M16.5 53L46 30L42.5 36.5Z" fill="#24839B" />
      <path d="M17.5 54L49.5 37.5L45 45Z" fill="#359DB6" />
      <path d="M16 55L50 43.5L44.5 55Z" fill="currentColor" />
      {/* Accent dot */}
      <circle cx="52.5" cy="36.5" r="3.4" fill="#2E94AE" />
    </svg>
  );
}

export function CorbelAvatar({
  initials,
  hue = 206,
  size = 36,
  ring = false,
}: {
  initials: string;
  hue?: number;
  size?: number;
  ring?: boolean;
}) {
  return (
    <span
      className="cb-av"
      style={
        {
          '--h': String(hue),
          width: size,
          height: size,
          fontSize: size <= 28 ? 11 : 12,
          boxShadow: ring ? '0 0 0 2px var(--cb-bg)' : undefined,
        } as CSSProperties
      }
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function CorbelCount({
  value,
  format = formatNum,
  duration = 1.1,
  delay = 0,
  className,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const c = animate(mv, value, { duration, delay, ease: [0.33, 1, 0.68, 1] });
    return () => c.stop();
  }, [value, duration, delay, reduce, mv]);
  return <motion.span className={className}>{text}</motion.span>;
}

export function CorbelDelta({
  label,
  down = false,
}: {
  label: string;
  down?: boolean;
}) {
  return (
    <span className={`cb-delta ${down ? 'is-down' : ''}`}>
      <ArrowUp size={12} strokeWidth={2.4} aria-hidden="true" />
      <span className="sr-only">{down ? 'attention ' : 'active '}</span>
      {label}
    </span>
  );
}

export function CorbelInfoDot({ text }: { text: string }) {
  return (
    <span
      className="cb-faint inline-grid place-items-center rounded-full"
      tabIndex={0}
      role="note"
      aria-label={text}
      title={text}
    >
      <Info size={14} aria-hidden="true" />
    </span>
  );
}

export function CorbelSegmented<T extends string>({
  items,
  value,
  onChange,
  label,
  small = false,
  tabs = false,
  counts,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  small?: boolean;
  tabs?: boolean;
  counts?: Partial<Record<T, number>>;
}) {
  const i = Math.max(
    0,
    items.findIndex((x) => x.id === value),
  );
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const n = (i + (e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length;
    const next = items[n];
    if (!next) return;
    onChange(next.id);
    const btn = e.currentTarget.querySelectorAll('button')[n];
    btn?.focus();
  };
  return (
    <div
      role={tabs ? 'tablist' : 'group'}
      aria-label={label}
      onKeyDown={onKey}
      className="cb-well relative inline-grid auto-cols-fr grid-flow-col rounded-full p-0.75"
    >
      <span
        className="pointer-events-none absolute inset-y-0.75 left-0.75"
        style={{ width: `calc((100% - 6px) / ${items.length})` }}
        aria-hidden="true"
      >
        <motion.span
          className="block h-full rounded-full bg-(--cb-glass-3) shadow-[0_2px_8px_rgba(20,40,56,.1)] [.cb[data-theme=dark]_&]:bg-white/15"
          initial={false}
          animate={{ x: `${i * 100}%` }}
          transition={{ duration: 0.5, ease: EXPO }}
        />
      </span>
      {items.map((it) => {
        const on = it.id === value;
        const n = counts?.[it.id];
        return (
          <button
            key={it.id}
            type="button"
            role={tabs ? 'tab' : undefined}
            aria-selected={tabs ? on : undefined}
            aria-pressed={tabs ? undefined : on}
            tabIndex={tabs && !on ? -1 : 0}
            onClick={() => onChange(it.id)}
            className={`relative z-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-colors ${
              small ? 'h-7 px-2.75 text-xs' : 'h-8 px-3.5 text-[12.5px]'
            } ${on ? '' : 'cb-muted hover:text-(--cb-text)'}`}
          >
            {it.label}
            {n !== undefined && (
              <span
                className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-4.5 transition-colors ${
                  on ? 'bg-(--cb-primary-soft) text-(--cb-primary-ink)' : 'cb-well cb-faint'
                }`}
              >
                {n}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface PillTabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
  trail?: ReactNode;
  attrs?: ButtonHTMLAttributes<HTMLButtonElement>;
  current?: boolean;
  sr?: string;
}

export function CorbelPillTabs<T extends string>({
  items,
  value,
  onSelect,
  label,
  variant,
}: {
  items: PillTabItem<T>[];
  value: T | null;
  onSelect: (v: T) => void;
  label: string;
  variant: 'ink' | 'glass';
}) {
  const track = useRef<HTMLDivElement>(null);
  const l = useMotionValue(0);
  const r = useMotionValue(0);
  const t = useMotionValue(0);
  const b = useMotionValue(0);
  const op = useMotionValue(0);
  const clip = useTransform(
    [l, r, t, b],
    ([a, c, d, e]) => `inset(${d}px ${c}px ${e}px ${a}px round 999px)`,
  );
  const prev = useRef<[number, number] | null>(null);
  const reduce = useReducedMotion();

  const place = useCallback(
    (animated: boolean) => {
      const box = track.current;
      if (!box) return;
      const el = value ? box.querySelector<HTMLElement>(`[data-tab="${value}"]`) : null;
      if (!el || !el.offsetWidth) {
        animate(op, 0, { duration: 0.2 });
        prev.current = null;
        return;
      }
      const W = box.scrollWidth;
      const H = box.offsetHeight;
      const L0 = el.offsetLeft;
      const R0 = W - (el.offsetLeft + el.offsetWidth);
      t.set(el.offsetTop);
      b.set(H - (el.offsetTop + el.offsetHeight));
      const p = prev.current;
      prev.current = [L0, R0];
      if (!animated || reduce || !p) {
        l.set(L0);
        r.set(R0);
        animate(op, 1, { duration: p || !animated ? 0 : 0.25 });
        return;
      }
      animate(op, 1, { duration: 0.2 });
      const right = L0 > p[0];
      animate(l, L0, { duration: right ? 0.55 : 0.36, ease: right ? IN_OUT : [0.22, 1, 0.36, 1] });
      animate(r, R0, { duration: right ? 0.36 : 0.55, ease: right ? [0.22, 1, 0.36, 1] : IN_OUT });
    },
    [value, reduce, l, r, t, b, op],
  );

  useLayoutEffect(() => {
    place(true);
  }, [place, items.length]);

  useEffect(() => {
    const box = track.current;
    if (!box) return;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(box);
    return () => ro.disconnect();
  }, [place]);

  const ink = variant === 'ink';
  const labelRow = (copy: boolean) =>
    items.map((it) => {
      const on = it.id === value;
      const inner = (
        <>
          {it.label}
          {it.count ? (
            <span
              className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold leading-4 ${
                copy
                  ? ink
                    ? 'bg-white/20 [.cb[data-theme=dark]_&]:bg-black/15'
                    : 'cb-well'
                  : 'cb-well'
              }`}
            >
              {it.count}
            </span>
          ) : null}
          {it.trail}
          {!copy && it.sr ? <span className="sr-only">{it.sr}</span> : null}
        </>
      );
      const cls = `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold ${
        ink ? 'px-4 py-2 text-[13px]' : 'px-3.5 py-1.5 text-[12.5px]'
      }`;
      return copy ? (
        <span key={it.id} className={cls}>
          {inner}
        </span>
      ) : (
        <button
          key={it.id}
          type="button"
          data-tab={it.id}
          aria-current={(it.current ?? on) ? 'page' : undefined}
          {...it.attrs}
          onClick={() => onSelect(it.id)}
          className={`${cls} relative z-1 transition-colors ${
            ink
              ? on
                ? ''
                : 'hover:bg-(--cb-well)'
              : on
                ? ''
                : 'cb-muted hover:text-(--cb-text)'
          }`}
        >
          {inner}
        </button>
      );
    });

  return (
    <nav
      aria-label={label}
      className={`cb-noscroll min-w-0 max-w-full overflow-x-auto rounded-full ${
        ink
          ? 'bg-(--cb-glass) shadow-[inset_0_0_0_1px_var(--cb-rim)]'
          : 'bg-(--cb-glass) shadow-[inset_0_0_0_1px_var(--cb-rim),var(--cb-shadow)] backdrop-blur-md'
      }`}
    >
      <div ref={track} className="relative flex w-max gap-0.5 p-1">
        {labelRow(false)}
        <motion.span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-2 flex gap-0.5 p-1 ${
            ink
              ? 'bg-(--cb-pill) text-(--cb-on-pill)'
              : 'bg-(--cb-glass-3) [.cb[data-theme=dark]_&]:bg-white/15'
          }`}
          style={{ clipPath: clip, opacity: op }}
        >
          {labelRow(true)}
        </motion.span>
      </div>
    </nav>
  );
}

export function CorbelRiseTitle({ text }: { text: string }) {
  const words = text.split(' ');
  let n = 0;
  return (
    <h1
      aria-label={text}
      className="text-[24px] font-semibold leading-[1.08] tracking-tight sm:text-[28px] lg:text-[clamp(26px,2.2vw,34px)]"
    >
      {words.map((w, wi) => (
        <span key={`${text}-${wi}`} aria-hidden="true">
          <span className="inline-block overflow-hidden pb-[.08em] align-top mb-[-0.08em]">
            {[...w].map((c, ci) => {
              const d = Math.min(n++ * 0.014, 0.35);
              return (
                <motion.span
                  key={ci}
                  className="inline-block"
                  initial={{ y: '105%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.65, ease: EXPO, delay: d }}
                >
                  {c}
                </motion.span>
              );
            })}
          </span>
          {wi < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </h1>
  );
}

export function CorbelOdometer({ value }: { value: number }) {
  const s = formatNum(value);
  return (
    <span className="inline-flex h-[1.3em] overflow-hidden leading-[1.3]" aria-hidden="true">
      {[...s].map((ch, i) =>
        /\d/.test(ch) ? (
          <span
            key={s.length - i}
            className="inline-block h-[1.3em] w-[.6em] overflow-hidden text-center"
          >
            <motion.span
              className="flex flex-col"
              initial={false}
              animate={{ y: `${-Number(ch) * 1.3}em` }}
              transition={{ duration: 0.85, ease: EXPO }}
            >
              {'0123456789'.split('').map((d) => (
                <span key={d} className="h-[1.3em]">
                  {d}
                </span>
              ))}
            </motion.span>
          </span>
        ) : (
          <span key={`s${s.length - i}`}>{ch}</span>
        ),
      )}
    </span>
  );
}

export function CorbelLand({
  i = 0,
  className = '',
  children,
  label,
}: {
  i?: number;
  className?: string;
  children: ReactNode;
  label?: string;
}) {
  return (
    <motion.section
      aria-label={label}
      className={className}
      initial={{ opacity: 0, y: 20, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.75, ease: EXPO, delay: 0.04 + i * 0.06 }}
    >
      {children}
    </motion.section>
  );
}

const fillY = (v: number, max: number) => (max <= 0 ? 100 : (1 - Math.min(1, v / max)) * 100);

export function CorbelMiniBars({ values, delay = 0.25 }: { values: number[]; delay?: number }) {
  const max = Math.max(1, ...values);
  return (
    <span className="flex h-10.5 items-stretch gap-1.25">
      {values.map((v, i) => (
        <span key={i} className="cb-well relative w-3.25 overflow-hidden rounded-[5px]">
          <motion.span
            className="absolute inset-0 rounded-[5px]"
            style={{ background: i === values.length - 1 ? 'var(--cb-primary)' : 'var(--cb-c2)' }}
            initial={{ y: '100%' }}
            animate={{ y: `${Math.min(88, fillY(v * 0.92, max))}%` }}
            transition={{ duration: 0.9, ease: EXPO, delay: delay + i * 0.08 }}
          />
        </span>
      ))}
    </span>
  );
}

export function CorbelSpark({ values, delay = 0.25 }: { values: number[]; delay?: number }) {
  const id = useId().replace(/:/g, '');
  const pts = values.length >= 2 ? values : [0, ...values, 0];
  const lo = Math.min(...pts);
  const hi = Math.max(lo + 1, ...pts);
  const xy = pts.map(
    (v, i) => [4 + i * (76 / Math.max(1, pts.length - 1)), 34 - ((v - lo) / (hi - lo)) * 28] as const,
  );
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const end = xy[xy.length - 1] ?? [80, 20];
  return (
    <svg viewBox="0 0 84 40" className="h-10 w-21 overflow-visible">
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--cb-c1)', stopOpacity: 0.28 }} />
          <stop offset="1" style={{ stopColor: 'var(--cb-c1)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <motion.path
        d={`${line} L80 40 L4 40 Z`}
        fill={`url(#${id}g)`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.7, delay: delay + 0.45 }}
      />
      <motion.path
        d={line}
        fill="none"
        stroke="var(--cb-c1)"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.1, ease: IN_OUT, delay }}
      />
      <motion.circle
        cx={end[0]}
        cy={end[1]}
        r={3.2}
        fill="var(--cb-surface)"
        stroke="var(--cb-c1)"
        strokeWidth={2.2}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.45, ease: BACK, delay: delay + 0.9 }}
      />
    </svg>
  );
}

export function CorbelMiniRing({ share, delay = 0.25 }: { share: number; delay?: number }) {
  const clamped = Math.max(0, Math.min(1, share));
  return (
    <span className="relative h-11.5 w-11.5">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
        <circle cx="22" cy="22" r="17" fill="none" strokeWidth={5} stroke="var(--cb-well)" />
        <motion.circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={5}
          stroke="var(--cb-c3)"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: clamped }}
          transition={{ duration: 1.2, ease: IN_OUT, delay }}
        />
      </svg>
      <b className="absolute inset-0 grid place-items-center text-[11px] font-semibold">
        <CorbelCount value={clamped * 100} format={(n) => `${Math.round(n)}%`} duration={1.1} delay={delay} />
      </b>
    </span>
  );
}

export function CorbelEqualiser({ values, delay = 0.25 }: { values: number[]; delay?: number }) {
  const max = Math.max(1, ...values);
  return (
    <span className="flex h-10.5 items-stretch gap-0.75">
      {values.map((v, i) => (
        <span key={i} className="cb-well relative w-1.25 overflow-hidden rounded-[3px]">
          <motion.span
            className="absolute inset-0 rounded-[3px]"
            style={{ background: i === values.length - 1 ? 'var(--cb-primary)' : 'var(--cb-c2)' }}
            initial={{ y: '100%' }}
            animate={{ y: `${Math.min(86, fillY(v, max))}%` }}
            transition={{ duration: 0.8, ease: EXPO, delay: delay + i * 0.04 }}
          />
        </span>
      ))}
    </span>
  );
}

const TICKS = 31;
const GAUGE_ARC = 'M30 125 A90 90 0 0 1 210 125';
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI;
  const r1 = 104;
  const r2 = i % 5 === 0 ? 113 : 109;
  return {
    x1: 120 + r1 * Math.cos(a),
    y1: 125 - r1 * Math.sin(a),
    x2: 120 + r2 * Math.cos(a),
    y2: 125 - r2 * Math.sin(a),
  };
});

export function CorbelGauge({
  score,
  badgeLabel,
}: {
  score: number;
  badgeLabel?: string;
}) {
  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const id = useId().replace(/:/g, '');
  const reduce = useReducedMotion();
  const v = useMotionValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (reduce) {
      v.set(clampedScore);
      return;
    }
    const c = animate(v, clampedScore, { duration: 1.4, delay: first.current ? 0.3 : 0, ease: IN_OUT });
    first.current = false;
    return () => c.stop();
  }, [clampedScore, reduce, v]);

  const len = useTransform(v, (x) => x / 100);
  const kx = useTransform(v, (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI));
  const ky = useTransform(v, (x) => 125 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI));
  const txt = useTransform(v, (x) => String(Math.round(x)));
  const [lit, setLit] = useState(-1);
  useMotionValueEvent(v, 'change', (x) => {
    const n = x > 0.5 ? Math.round((x / 100) * (TICKS - 1)) : -1;
    setLit((p) => (p === n ? p : n));
  });

  return (
    <div className="relative mx-auto mt-0.5 w-full max-w-70">
      <svg
        viewBox="0 0 240 136"
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={`Readiness score ${clampedScore} of 100`}
      >
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" style={{ stopColor: 'var(--cb-c2)' }} />
            <stop offset=".55" style={{ stopColor: 'var(--cb-c1)' }} />
            <stop offset="1" style={{ stopColor: 'var(--cb-c4)' }} />
          </linearGradient>
        </defs>
        <g>
          {TICK_LINES.map((t, i) => (
            <line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke="var(--cb-primary)"
              strokeWidth={2}
              strokeLinecap="round"
              style={{ opacity: i <= lit ? 0.85 : 0.14, transition: 'opacity .25s' }}
            />
          ))}
        </g>
        <path d={GAUGE_ARC} fill="none" stroke="var(--cb-well)" strokeWidth={16} strokeLinecap="round" />
        <motion.path
          d={GAUGE_ARC}
          fill="none"
          stroke={`url(#${id}g)`}
          strokeWidth={16}
          strokeLinecap="round"
          style={{ pathLength: len }}
        />
        <motion.circle r={10} cx={kx} cy={ky} fill="var(--cb-surface)" stroke="var(--cb-primary)" strokeWidth={3} />
        <motion.circle r={4} cx={kx} cy={ky} fill="var(--cb-primary)" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
        <p className="flex items-center gap-1.5">
          <motion.b className="text-[34px] font-semibold leading-none tracking-[-0.035em]">{txt}</motion.b>
          {badgeLabel ? (
            <span className="cb-delta">{badgeLabel}</span>
          ) : null}
        </p>
        <small className="cb-faint text-xs">of 100 points</small>
      </div>
    </div>
  );
}

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  secondaryLabel: string;
  secondaryValue: number;
  note?: string;
}

export function CorbelLensBarChart({
  title,
  tooltipInfo,
  subtitle,
  items,
}: {
  title: string;
  tooltipInfo: string;
  subtitle: string;
  items: BarDatum[];
}) {
  const safeItems = items.length ? items : [{ key: 'empty', label: 'None', value: 0, secondaryLabel: 'Accounts', secondaryValue: 0 }];
  const [pinned, setPinned] = useState(0);
  const [shown, setShown] = useState(0);
  const [capKey, setCapKey] = useState(0);
  const activeIdx = Math.min(shown, safeItems.length - 1);
  const active = safeItems[activeIdx]!;

  const maxRaw = Math.max(1, ...safeItems.map((d) => d.value));
  const step = Math.max(1, Math.ceil(maxRaw / 4));
  const axisMax = step * 4;
  const avg = safeItems.reduce((s, d) => s + d.value, 0) / safeItems.length;
  const H = 220;
  const barTop = (H * fillY(active.value, axisMax)) / 100;
  const tipY = Math.max(-8, barTop - 86);
  const pctAcross = safeItems.length > 1 ? activeIdx / (safeItems.length - 1) : 0.5;

  return (
    <>
      <header className="mb-3.5 flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          {title} <CorbelInfoDot text={tooltipInfo} />
        </h2>
        <span className="cb-faint text-[12.5px] sm:ml-auto">{subtitle}</span>
      </header>
      <div className="relative pb-7">
        <div className="relative h-55">
          {/* Y-axis ticks */}
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="relative h-0 pl-10">
                <i className="block border-t border-dashed border-(--cb-line-2)" />
                <span className="cb-faint absolute left-0 -top-2 w-8 text-right text-[11px]">
                  {Math.round(axisMax * (1 - i / 4))}
                </span>
              </div>
            ))}
          </div>
          {/* Average dashed rule */}
          <motion.div
            className="pointer-events-none absolute left-10 right-0 top-0 z-2 h-0 border-t-[1.5px] border-dashed border-(--cb-c4)"
            initial={{ opacity: 0, y: H }}
            animate={{ opacity: 1, y: H * (1 - avg / axisMax) }}
            transition={{ duration: 0.9, ease: EXPO }}
            aria-hidden="true"
          >
            <span className="absolute -top-5.25 right-0 rounded-md bg-(--cb-sea-soft) px-1.75 py-px text-[11px] font-semibold text-(--cb-sea)">
              avg {avg.toFixed(1)}
            </span>
          </motion.div>

          <div
            className="absolute inset-y-0 left-10 right-0 grid"
            style={{ gridTemplateColumns: `repeat(${safeItems.length}, minmax(0, 1fr))` }}
            onPointerLeave={() => setShown(pinned)}
          >
            {/* Gliding active lens bar */}
            <motion.div
              className="pointer-events-none absolute inset-y-0 left-0 z-1 flex justify-center"
              style={{ width: `${100 / safeItems.length}%` }}
              animate={{ x: `${activeIdx * 100}%` }}
              transition={{ duration: 0.5, ease: EXPO }}
              aria-hidden="true"
            >
              <span className="relative h-full w-[min(36px,66%)] overflow-hidden rounded-full">
                <motion.span
                  className="cb-lens absolute inset-0 rounded-full"
                  initial={{ y: '100%' }}
                  animate={{ y: `${Math.min(92, fillY(active.value, axisMax))}%` }}
                  transition={{ duration: 0.55, ease: EXPO }}
                >
                  <motion.span
                    key={capKey}
                    className="absolute left-1/2 top-1.75 -ml-1.25 h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,.3)]"
                    initial={{ scale: capKey ? 1.7 : 1 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: 0.5, ease: BACK }}
                  />
                </motion.span>
              </span>
            </motion.div>

            {safeItems.map((item, i) => (
              <button
                key={item.key}
                type="button"
                aria-label={`${item.label}: ${item.value} listings`}
                onPointerEnter={() => setShown(i)}
                onFocus={() => setShown(i)}
                onBlur={() => setShown(pinned)}
                onClick={() => {
                  setPinned(i);
                  setShown(i);
                  setCapKey((k) => k + 1);
                }}
                className="group relative flex h-full justify-center rounded-[10px]"
              >
                <span className="relative h-full w-[min(36px,66%)] overflow-hidden rounded-full">
                  <motion.span
                    className="cb-hatch absolute inset-0 rounded-full"
                    initial={{ y: '100%' }}
                    animate={{ y: `${Math.min(92, fillY(item.value, axisMax))}%` }}
                    transition={{ duration: 0.8, ease: EXPO, delay: 0.1 + i * 0.05 }}
                  />
                </span>
                <span
                  className={`absolute -bottom-6.25 text-[11px] transition-colors ${
                    i === activeIdx ? 'font-semibold' : 'cb-faint'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            ))}

            {/* Moving Tooltip */}
            <motion.div
              className="pointer-events-none absolute left-0 top-0 z-3"
              style={{ width: `${100 / safeItems.length}%` }}
              animate={{ x: `${activeIdx * 100}%`, y: tipY }}
              transition={{ duration: 0.5, ease: EXPO }}
              aria-hidden="true"
            >
              <motion.div
                className="cb-tip absolute left-1/2 top-0 min-w-38 rounded-xl px-3 py-2 text-xs"
                animate={{ x: `-${12 + pctAcross * 76}%` }}
                transition={{ duration: 0.5, ease: EXPO }}
              >
                <p className="mb-1 flex items-center justify-between gap-2 font-semibold">
                  <span>{active.label}</span>
                  {active.note ? (
                    <em className="rounded-[5px] bg-[rgba(142,195,234,.25)] px-1.5 py-px text-[10px] not-italic">
                      {active.note}
                    </em>
                  ) : null}
                </p>
                <dl className="m-0 grid gap-0.5">
                  <div className="flex justify-between gap-4">
                    <dt className="opacity-70">Listings</dt>
                    <dd className="m-0 font-semibold">{active.value}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="opacity-70">{active.secondaryLabel}</dt>
                    <dd className="m-0 font-semibold">{active.secondaryValue}</dd>
                  </div>
                </dl>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </div>
    </>
  );
}

const GAP = 1.6;
export function CorbelDonut({
  title,
  tooltip,
  totalLabel,
  deltaText,
  parts,
}: {
  title: string;
  tooltip: string;
  totalLabel: string;
  deltaText: string;
  parts: Array<{ label: string; value: number }>;
}) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const safeTotal = Math.max(1, total);
  const [focus, setFocus] = useState(-1);

  let acc = 0;
  const segs = parts.map((p) => {
    const s = { start: acc, len: total > 0 ? (p.value / safeTotal) * 100 : 0 };
    acc += s.len;
    return s;
  });
  const big = parts.reduce((b, p, j) => (p.value > (parts[b]?.value ?? 0) ? j : b), 0);
  const k = focus < 0 ? big : focus;
  const active = parts[k];

  return (
    <>
      <header className="mb-3.5 flex min-h-8 items-center">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          {title} <CorbelInfoDot text={tooltip} />
        </h2>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_156px] items-center gap-4 max-sm:grid-cols-1">
        <div className="min-w-0">
          <p className="text-[26px] font-semibold leading-[1.1] tracking-tight">
            <CorbelCount value={total} format={formatNum} duration={1} />
          </p>
          <p className="cb-faint mt-1.5 flex items-center gap-1.5 text-[12.5px]">
            {totalLabel} <span className="cb-delta">{deltaText}</span>
          </p>
          <ul className="m-0 mt-3 grid list-none gap-0.5 p-0">
            {parts.map((part, i) => (
              <li key={part.label}>
                <button
                  type="button"
                  aria-pressed={focus === i}
                  onPointerEnter={() => setFocus(i)}
                  onPointerLeave={() => setFocus(-1)}
                  onClick={() => setFocus((f) => (f === i ? -1 : i))}
                  className={`-ml-2 flex w-full items-center gap-2 rounded-[9px] px-2 py-1.5 transition-[background-color,opacity] duration-200 hover:bg-(--cb-well) ${
                    focus >= 0 && focus !== i ? 'opacity-40' : ''
                  }`}
                >
                  <i
                    className="h-2.5 w-2.5 flex-none rounded-[3px]"
                    style={{ background: `var(--cb-c${(i % 5) + 1})` }}
                  />
                  <span className="cb-muted flex-1 text-left text-[12.5px]">{part.label}</span>
                  <b className="text-[12.5px] font-semibold">{formatNum(part.value)}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative aspect-square w-39 max-sm:row-start-1 max-sm:justify-self-center">
          <svg viewBox="0 0 160 160" className="block h-full w-full overflow-visible" role="img" aria-label={title}>
            <circle cx="80" cy="80" r="62" fill="none" stroke="var(--cb-well)" strokeWidth={20} />
            {total > 0 &&
              segs.map((s, i) =>
                s.len > 0 ? (
                  <motion.circle
                    key={parts[i]?.label || i}
                    cx="80"
                    cy="80"
                    r="62"
                    fill="none"
                    strokeWidth={20}
                    stroke={`var(--cb-c${(i % 5) + 1})`}
                    className="cursor-pointer"
                    onPointerEnter={() => setFocus(i)}
                    onPointerLeave={() => setFocus(-1)}
                    initial={{ pathLength: 0, rotate: -90 }}
                    animate={{
                      pathLength: Math.max(0, s.len - GAP) / 100,
                      rotate: -90 + (s.start + GAP / 2) * 3.6,
                      opacity: focus < 0 || focus === i ? 1 : 0.32,
                      scale: focus === i ? 1.05 : 1,
                    }}
                    transition={{
                      pathLength: { duration: 0.9, ease: IN_OUT, delay: 0.12 * i },
                      rotate: { duration: 0.9, ease: IN_OUT, delay: 0.12 * i },
                      default: { duration: 0.35, ease: CALM },
                    }}
                    style={{ originX: '50%', originY: '50%' }}
                  />
                ) : null,
              )}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <b className="text-[24px] font-semibold leading-[1.1] tracking-[-0.03em]">
              {total > 0 && active ? `${Math.round((active.value / safeTotal) * 100)}%` : '0%'}
            </b>
            <small className="cb-faint text-xs">{total > 0 && active ? active.label : 'No listings'}</small>
          </div>
        </div>
      </div>
    </>
  );
}

export function CorbelSheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => closeRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-70">
          <motion.div
            className="absolute inset-0 bg-[rgba(14,24,32,.28)] backdrop-blur-[6px] [.cb[data-theme=dark]_&]:bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : 'Details'}
            className="cb-float absolute bottom-3 right-3 top-3 flex w-[min(460px,calc(100vw-24px))] flex-col overflow-hidden rounded-[28px] max-sm:inset-0 max-sm:w-full max-sm:rounded-none"
            initial={{ x: '105%' }}
            animate={{ x: 0 }}
            exit={{ x: '105%' }}
            transition={{ duration: 0.5, ease: EXPO }}
          >
            <div className="flex items-center gap-2.5 border-b border-(--cb-line) px-5.5 py-5">
              <h2 className="text-[20px] font-bold tracking-[-0.02em]">{title}</h2>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="cb-muted ml-auto grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-(--cb-well) hover:text-(--cb-text)"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="cb-scroll grid flex-1 content-start gap-4 overflow-y-auto p-5.5">
              {children}
            </div>
            {footer && (
              <div className="flex items-center justify-end gap-2 border-t border-(--cb-line) px-5.5 py-3.5">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function CorbelSwitch({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-7 w-12 flex-none items-center rounded-full p-0.75 transition-colors duration-300 ${
        on ? 'bg-(--cb-pill)' : 'bg-(--cb-line-2)'
      }`}
    >
      <motion.span
        aria-hidden="true"
        className={`block h-5.5 w-5.5 rounded-full shadow-[0_1px_3px_rgba(0,0,0,.2)] ${
          on ? 'bg-(--cb-on-pill)' : 'bg-white'
        }`}
        initial={false}
        animate={{ x: on ? 20 : 0 }}
        transition={{ duration: 0.35, ease: CALM }}
      />
    </button>
  );
}

export function CorbelPalettePicker({
  value,
  onChange,
}: {
  value: CorbelPalette;
  onChange: (p: CorbelPalette) => void;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (i: number) => (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const d =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + PALETTE_OPTS.length) % PALETTE_OPTS.length;
    const opt = PALETTE_OPTS[n];
    if (!opt) return;
    onChange(opt.id);
    refs.current[n]?.focus();
  };

  return (
    <div role="radiogroup" aria-label="Color palette" className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-4">
      {PALETTE_OPTS.map((p, i) => {
        const on = p.id === value;
        return (
          <button
            key={p.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(p.id)}
            onKeyDown={onKey(i)}
            className={`relative flex items-center gap-2.5 rounded-[14px] p-2 pr-3 text-[13px] font-semibold transition-[background-color,box-shadow] duration-300 ${
              on
                ? 'bg-(--cb-glass-3) shadow-[inset_0_0_0_1.5px_var(--cb-text)]'
                : 'bg-(--cb-glass-2) shadow-[inset_0_0_0_1px_var(--cb-line-2)] hover:bg-(--cb-glass-3)'
            }`}
          >
            <span
              aria-hidden="true"
              className="grid h-7 w-7 flex-none grid-cols-2 overflow-hidden rounded-[9px] shadow-[inset_0_0_0_1px_rgba(0,0,0,.08)]"
            >
              {p.sw.map((c) => (
                <i key={c} style={{ background: c }} />
              ))}
            </span>
            {p.label}
            {on && (
              <span
                aria-hidden="true"
                className="ml-auto grid h-4.5 w-4.5 place-items-center rounded-full bg-(--cb-pill) text-(--cb-on-pill)"
              >
                <Check size={11} strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function CorbelThemeButton({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useCorbelAppearance();
  return (
    <button
      type="button"
      onClick={(e) => toggleTheme(e.currentTarget)}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      className={`inline-grid h-10 w-10 place-items-center rounded-full bg-(--cb-glass-2) text-(--cb-text) shadow-[inset_0_0_0_1px_var(--cb-rim)] hover:bg-(--cb-glass-3) transition-colors ${className}`}
    >
      {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
    </button>
  );
}

export function CorbelAuthShell({
  children,
  topLink,
  icon,
  title,
  subtitle,
  adminTone = false,
}: {
  children: ReactNode;
  topLink?: ReactNode;
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  adminTone?: boolean;
}) {
  const { theme, palette } = useCorbelAppearance();
  return (
    <div
      data-theme={adminTone ? 'dark' : theme}
      data-palette={palette}
      className={`cb relative isolate min-h-screen flex items-center justify-center px-4 py-12 overflow-x-clip ${
        adminTone ? 'cb-admin' : ''
      }`}
    >
      <div className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      {!adminTone && (
        <div className="fixed right-4 top-4 z-20 sm:right-6 sm:top-6">
          <CorbelThemeButton />
        </div>
      )}

      <motion.main
        className="w-full max-w-md space-y-6"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EXPO }}
      >
        <div className="text-center space-y-2.5">
          {topLink}
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-(--cb-pill) text-(--cb-on-pill) shadow-sm">
            {icon || <CorbelLogo className="h-6 w-6" />}
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="cb-muted text-sm">{subtitle}</p>}
        </div>

        <div className="cb-pane p-6 sm:p-7">{children}</div>
      </motion.main>
    </div>
  );
}

