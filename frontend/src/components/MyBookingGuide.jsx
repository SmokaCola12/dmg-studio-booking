import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '../styles/guide.css';

/**
 * After a booking is done, show once where to find it again.
 * Phones: spotlight "More", then open the menu and spotlight "My booking" inside it.
 * Wider screens: "My booking" is in the header, so spotlight that link.
 * Shown once per device; Escape, "Got it" or a tap on the dimmed page closes it.
 */

const SEEN_KEY = 'dmg.myBookingGuide';
const PHONE = '(max-width: 640px)';

const TEXT = {
  more: { title: 'Your booking is saved', body: 'You can find it any time under More.', action: 'Show me' },
  item: {
    title: 'Tap My booking',
    body: 'Enter your booking code and mobile number to check, change or cancel it.',
    action: 'Got it',
  },
  link: {
    title: 'Your booking is saved',
    body: 'Find it any time under My booking, with your booking code and mobile number.',
    action: 'Got it',
  },
};

// Only an element that is actually on screen counts (the phone-only menu item is hidden on
// wider screens, and the header link is hidden on phones).
const visible = (el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? el : null;
};

const findTarget = (step) => {
  if (step === 'more') return visible(document.querySelector('.site-header .more-btn'));
  if (step === 'item') return visible(document.querySelector('.more-pop .more-only-sm'));
  if (step === 'link') return visible(document.querySelector('.site-nav a.nav-link[href="/check"]'));
  return null;
};

const menuOpen = () => document.querySelector('.site-header .more-btn')?.getAttribute('aria-expanded') === 'true';

export function MyBookingGuide({ show }) {
  const [step, setStep] = useState(null); // null | more | item | link
  const [rect, setRect] = useState(null);
  const actionRef = useRef(null);

  // Start once the page has settled (and the splash screen, which plays on page changes, has gone).
  useEffect(() => {
    if (!show) return undefined;
    try {
      if (localStorage.getItem(SEEN_KEY) === '1') return undefined;
    } catch {
      /* private mode: show it */
    }
    let timer = 0;
    const started = Date.now();
    const go = () => {
      if (document.querySelector('.splash') && Date.now() - started < 8000) {
        timer = setTimeout(go, 200);
        return;
      }
      timer = setTimeout(() => {
        const phone = window.matchMedia(PHONE).matches;
        const first = phone ? 'more' : 'link';
        if (!findTarget(first)) return;
        try {
          localStorage.setItem(SEEN_KEY, '1');
        } catch {
          /* ignore */
        }
        setStep(first);
      }, 900);
    };
    go();
    return () => clearTimeout(timer);
  }, [show]);

  const close = useCallback(() => {
    if (menuOpen()) document.querySelector('.site-header .more-btn')?.click();
    setStep(null);
  }, []);

  const next = useCallback(() => {
    if (step !== 'more') return close();
    if (!menuOpen()) document.querySelector('.site-header .more-btn')?.click();
    setStep('item');
  }, [step, close]);

  // Keep the spotlight on its target (the menu animates in; the page can scroll or resize).
  useLayoutEffect(() => {
    if (!step) return undefined;
    let raf = 0;
    let frames = 0;
    const measure = () => {
      // The screen switched between phone and wide (rotation, resized window): use that layout's version.
      const phone = window.matchMedia(PHONE).matches;
      if (!phone && (step === 'more' || step === 'item')) {
        if (menuOpen()) document.querySelector('.site-header .more-btn')?.click();
        setStep('link');
        return;
      }
      if (phone && step === 'link') {
        setStep('more');
        return;
      }
      const el = findTarget(step);
      if (!el && frames > 30) {
        // Nothing to point at (e.g. the menu was closed by hand): stop rather than point at a corner.
        close();
        return;
      }
      if (el) {
        const r = el.getBoundingClientRect();
        setRect((prev) =>
          prev && prev.left === r.left && prev.top === r.top && prev.width === r.width && prev.height === r.height
            ? prev
            : { left: r.left, top: r.top, width: r.width, height: r.height }
        );
      }
      // Follow the menu's open animation for a moment, then only on scroll/resize.
      if (frames++ < 40) raf = requestAnimationFrame(measure);
    };
    measure();
    const onMove = () => {
      frames = 38;
      cancelAnimationFrame(raf);
      measure();
    };
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [step, close]);

  // On phones the first step moves on by itself after a moment.
  useEffect(() => {
    if (step !== 'more') return undefined;
    const t = setTimeout(next, 2600);
    return () => clearTimeout(t);
  }, [step, next]);

  useEffect(() => {
    if (!step) return undefined;
    actionRef.current?.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [step, close]);

  if (!step || !rect) return null;

  const pad = 6;
  const vw = window.innerWidth;
  const w = Math.min(300, vw - 24);
  const cx = rect.left + rect.width / 2;
  const left = Math.max(12, Math.min(cx - w / 2, vw - w - 12));
  const text = TEXT[step];

  return createPortal(
    <div className="guide" role="dialog" aria-modal="true" aria-labelledby="guide-title" aria-describedby="guide-body">
      <div className="guide-dim" onClick={close} />
      <div
        className={`guide-ring guide-ring--${step}`}
        style={{
          left: rect.left - pad,
          top: rect.top - pad,
          width: rect.width + pad * 2,
          height: rect.height + pad * 2,
        }}
        aria-hidden="true"
      />
      <div
        key={step}
        className="guide-bubble"
        style={{ left, top: rect.top + rect.height + pad + 14, width: w, '--arrow-x': `${cx - left}px` }}
      >
        <p id="guide-title" className="guide-title">
          {text.title}
        </p>
        <p id="guide-body" className="guide-body">
          {text.body}
        </p>
        <div className="guide-actions">
          {step === 'more' && (
            <button type="button" className="guide-skip" onClick={close}>
              Skip
            </button>
          )}
          <button ref={actionRef} type="button" className="btn btn-primary btn-sm" onClick={next}>
            {text.action}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
