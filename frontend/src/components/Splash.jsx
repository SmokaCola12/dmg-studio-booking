import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

const SHOW_MS = 3000;
const REDUCED_MS = 1000; // prefers-reduced-motion: no sliding faders, so it only needs a moment
const MIN_FIRST_MS = 1200; // on the first load, never show it for less than this
const SKIP_AFTER_MS = 600; // a tap skips it once it has been visible this long
const FADE_MS = 400;
const BEHIND = ['#main', '.site-header', '.site-footer'];

/** Milliseconds since the page started loading (0 where the browser can't tell us). */
function sinceNavigationStart() {
  try {
    const t = performance.now();
    return Number.isFinite(t) && t > 0 ? t : 0;
  } catch {
    return 0;
  }
}

/**
 * A 3 second loading modal on the public site: three mixer faders slide into place, then the DMG Studio name appears.
 * It runs on the first load and again on every change of page (not for the admin, and not for a #hash on the same page).
 * On the first load the 3 seconds count from when the page started loading, so slow phones don't wait longer.
 * A tap, Enter or Escape skips it once it has been visible for a moment.
 */
export default function Splash() {
  const { pathname } = useLocation();
  const [run, setRun] = useState({ id: 0, phase: pathname.startsWith('/admin') ? 'gone' : 'show' });
  const [skippable, setSkippable] = useState(false);
  const timers = useRef([]);
  const lastPath = useRef(null);

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  // Layout effect: the splash covers the screen in the same frame the address changes, before the next page can paint.
  useLayoutEffect(() => {
    if (pathname.startsWith('/admin')) {
      clearTimers();
      setSkippable(false);
      setRun((r) => ({ id: r.id, phase: 'gone' }));
      lastPath.current = pathname;
      return undefined;
    }
    // Same path as last time means this is the first load (or React re-running the effect), not a page change.
    const isFirst = lastPath.current === null || lastPath.current === pathname;
    lastPath.current = pathname;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const total = reduced ? REDUCED_MS : isFirst ? Math.max(MIN_FIRST_MS, SHOW_MS - sinceNavigationStart()) : SHOW_MS;

    setRun((r) => ({ id: r.id + 1, phase: 'show' }));
    setSkippable(false);
    timers.current = [
      setTimeout(() => setSkippable(true), Math.min(SKIP_AFTER_MS, total - FADE_MS)),
      setTimeout(() => setRun((r) => ({ ...r, phase: 'fade' })), total - FADE_MS),
      setTimeout(() => setRun((r) => ({ ...r, phase: 'gone' })), total),
    ];
    return clearTimers;
  }, [pathname]);

  const open = run.phase !== 'gone';
  const canSkip = open && run.phase === 'show' && skippable;

  const skip = useCallback(() => {
    clearTimers();
    setSkippable(false);
    setRun((r) => (r.phase === 'show' ? { ...r, phase: 'fade' } : r));
    timers.current = [setTimeout(() => setRun((r) => ({ ...r, phase: 'gone' })), FADE_MS)];
  }, []);

  useEffect(() => {
    if (!canSkip) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        skip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canSkip, skip]);

  useEffect(() => {
    document.documentElement.classList.toggle('splash-open', open);
    return () => document.documentElement.classList.remove('splash-open');
  }, [open]);

  // Keep Tab and screen readers out of the page behind the splash.
  useEffect(() => {
    if (!open) return undefined;
    const els = BEHIND.flatMap((sel) => Array.from(document.querySelectorAll(sel)));
    els.forEach((el) => el.setAttribute('inert', ''));
    return () => els.forEach((el) => el.removeAttribute('inert'));
  }, [open, run.id]);

  useEffect(() => clearTimers, []);

  if (!open) return null;

  return (
    <div
      key={run.id}
      className={`splash${run.phase === 'fade' ? ' is-leaving' : ''}`}
      role="status"
      aria-label="Loading DMG Studio"
      data-skippable={canSkip ? '' : undefined}
      onClick={canSkip ? skip : undefined}
    >
      <svg className="splash-mark" viewBox="0 0 260 220" aria-hidden="true" focusable="false">
        <rect x="42" y="4" width="8" height="212" rx="4" fill="#f2efe9" />
        <rect x="126" y="4" width="8" height="212" rx="4" fill="#f2efe9" />
        <rect x="210" y="4" width="8" height="212" rx="4" fill="#f2efe9" />
        <g className="splash-cap splash-cap-1">
          <rect x="12" y="128" width="68" height="40" rx="8" fill="#f2efe9" />
          <rect x="22" y="146" width="48" height="4" rx="2" fill="#111214" />
        </g>
        <g className="splash-cap splash-cap-2">
          <rect x="96" y="36" width="68" height="40" rx="8" fill="#e0322b" />
          <rect x="106" y="54" width="48" height="4" rx="2" fill="#111214" />
        </g>
        <g className="splash-cap splash-cap-3">
          <rect x="180" y="88" width="68" height="40" rx="8" fill="#f2efe9" />
          <rect x="190" y="106" width="48" height="4" rx="2" fill="#111214" />
        </g>
      </svg>
      <p className="splash-name">
        <span className="splash-dmg">DMG</span>
        <span className="splash-studio">Studio</span>
      </p>
      {canSkip && <p className="splash-hint">Tap to skip</p>}
    </div>
  );
}
