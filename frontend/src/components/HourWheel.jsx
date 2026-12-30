import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { hourLabel, rangeLabel } from '../lib/format.js';

/** Row height in px: also the tap target, so keep it at 44 or more. Five rows show at a time. */
const ROW = 44;
const VISIBLE = 5;
/** Degrees each row turns on the cylinder, and the cylinder radius that keeps rows touching. */
const STEP = 21;
const RADIUS = ROW / (2 * Math.tan(((STEP / 2) * Math.PI) / 180));

const PERIODS = [
  { key: 'morning', label: 'Morning', test: (h) => h < 12 },
  { key: 'afternoon', label: 'Afternoon', test: (h) => h >= 12 && h < 18 },
  { key: 'evening', label: 'Evening', test: (h) => h >= 18 },
];
const periodOf = (h) => PERIODS.find((p) => p.test(h));

/** Rows above the first time and below the last, so the wheel never shows an empty well (decoration only). */
const GHOSTS = (VISIBLE - 1) / 2;

/** A tiny buzz where the phone allows it (Android, after the first tap); silent elsewhere. */
const buzz = (ms) => {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  navigator.vibrate?.(ms);
};

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * iOS-style start-time wheel for phones. Same data as SlotGrid: `slots` is [{ hour, end, disabled?, few? }].
 * Disabled rows are shown dimmed, cannot be picked, and the snap skips over them.
 * Scrolling the wheel (or tapping a row, or arrow keys) picks the row that lands in the middle.
 * Nothing is picked until the customer moves the wheel, so `value` can stay null like the grid.
 */
export function HourWheel({ slots: allSlots, value, onChange, label = 'Start time' }) {
  // Start times that would run past closing are left off the wheel (the list view still shows them).
  const slots = useMemo(() => allSlots.filter((s) => s.reason !== 'closing'), [allSlots]);
  const uid = useId();
  const scRef = useRef(null);
  const bandRef = useRef(null);
  const rowsRef = useRef([]);
  const userRef = useRef(false); // true while the customer is driving the scroll
  const settleRef = useRef(0);
  const rafRef = useRef(0);
  const tickRef = useRef(-1);
  const placedRef = useRef(false);
  const ghostRef = useRef([]);
  const targetRef = useRef(null); // row a programmatic scroll is heading to

  const selIdx = slots.findIndex((s) => s.hour === value && !s.disabled);
  const firstEnabled = slots.findIndex((s) => !s.disabled);
  const [active, setActive] = useState(selIdx >= 0 ? selIdx : Math.max(firstEnabled, 0));
  const slotKey = slots.map((s) => `${s.hour}${s.disabled ? 'x' : ''}`).join(',');

  const optId = (i) => `${uid}-opt-${i}`;

  /** Nearest enabled row to `i`, looking in `dir` first on a tie (1 = later, -1 = earlier). */
  const nearestEnabled = useCallback(
    (i, dir = 1) => {
      if (slots[i] && !slots[i].disabled) return i;
      for (let d = 1; d < slots.length; d++) {
        const a = i + d * dir;
        const b = i - d * dir;
        if (slots[a] && !slots[a].disabled) return a;
        if (slots[b] && !slots[b].disabled) return b;
      }
      return -1;
    },
    [slots]
  );

  /** Bend the rows onto the cylinder for the current scroll position. */
  const paint = useCallback(() => {
    const sc = scRef.current;
    if (!sc) return;
    const pos = sc.scrollTop / ROW;
    const flat = reducedMotion();
    const bend = (el, i) => {
      if (!el) return;
      const d = i - pos;
      const theta = Math.max(-90, Math.min(90, d * STEP));
      const rad = (theta * Math.PI) / 180;
      const fade = Math.max(0, Math.cos(rad));
      if (flat) {
        el.style.transform = '';
        el.style.opacity = String(Math.max(0.25, 1 - Math.abs(d) * 0.3));
      } else {
        const dy = RADIUS * Math.sin(rad) - d * ROW;
        el.style.transform = `perspective(520px) translateY(${dy.toFixed(2)}px) rotateX(${(-theta).toFixed(2)}deg)`;
        el.style.opacity = String(Math.abs(theta) >= 89 ? 0 : 0.15 + 0.85 * fade * fade);
      }
    };
    rowsRef.current.forEach(bend);
    // Ghost rows sit at -GHOSTS..-1 before the first time and n..n+GHOSTS-1 after the last.
    ghostRef.current.forEach((el, k) => bend(el, k < GHOSTS ? k - GHOSTS : rowsRef.current.length + (k - GHOSTS)));
  }, []);

  const scrollToIdx = useCallback((i, smooth = true) => {
    const sc = scRef.current;
    if (!sc || i < 0) return;
    const top = i * ROW;
    if (Math.abs(sc.scrollTop - top) < 1) return;
    targetRef.current = i;
    sc.scrollTo({ top, behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
  }, []);

  /** The little "thunk" of a detent: the band pops and the phone buzzes once where it can. */
  const thunk = useCallback(() => {
    if (!reducedMotion()) {
      bandRef.current?.animate?.(
        [{ transform: 'scale(1.045, 1.12)' }, { transform: 'scale(1)' }],
        { duration: 360, easing: 'cubic-bezier(0.3, 1.7, 0.5, 1)' }
      );
    }
    try {
      buzz(8);
    } catch {
      /* not allowed here: fine */
    }
  }, []);

  const pick = useCallback(
    (i) => {
      const s = slots[i];
      if (!s || s.disabled) return;
      setActive(i);
      if (s.hour !== value) {
        onChange(s.hour);
        thunk();
      }
    },
    [slots, value, onChange, thunk]
  );

  /** The wheel came to rest: land on an enabled row and pick it if the customer moved it. */
  const settle = useCallback(() => {
    const sc = scRef.current;
    if (!sc) return;
    // A scroll we started: land exactly on its row (finish it if the browser cut the smooth scroll short).
    if (targetRef.current !== null && !userRef.current) {
      const t = targetRef.current;
      targetRef.current = null;
      if (Math.abs(sc.scrollTop - t * ROW) > 1) sc.scrollTop = t * ROW;
      setActive(t);
      paint();
      return;
    }
    targetRef.current = null;
    const raw = sc.scrollTop / ROW;
    const idx = Math.max(0, Math.min(slots.length - 1, Math.round(raw)));
    const target = nearestEnabled(idx, raw >= active ? 1 : -1);
    if (target < 0) return;
    if (target !== idx || Math.abs(sc.scrollTop - target * ROW) > 1) scrollToIdx(target);
    if (userRef.current) {
      userRef.current = false;
      pick(target);
    } else {
      setActive(target);
    }
  }, [slots.length, nearestEnabled, active, scrollToIdx, pick, paint]);

  const onScroll = () => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(paint);
    const sc = scRef.current;
    // A light tick each time an open row passes the middle while the customer is spinning it.
    const mid = Math.round(sc.scrollTop / ROW);
    if (userRef.current && mid !== tickRef.current && slots[mid] && !slots[mid].disabled) {
      tickRef.current = mid;
      try {
        buzz(3);
      } catch {
        /* ignore */
      }
    }
    clearTimeout(settleRef.current);
    settleRef.current = setTimeout(settle, 140);
  };

  // scrollend lands sooner than the timeout where the browser has it.
  useEffect(() => {
    const sc = scRef.current;
    if (!sc || !('onscrollend' in window)) return undefined;
    const end = () => {
      clearTimeout(settleRef.current);
      settle();
    };
    sc.addEventListener('scrollend', end);
    return () => sc.removeEventListener('scrollend', end);
  }, [settle]);

  useEffect(
    () => () => {
      clearTimeout(settleRef.current);
      cancelAnimationFrame(rafRef.current);
    },
    []
  );

  // Place the wheel: on the picked time if there is one, else the first open time (not picked yet).
  useLayoutEffect(() => {
    const i = selIdx >= 0 ? selIdx : nearestEnabled(Math.min(active, slots.length - 1));
    if (i >= 0) {
      userRef.current = false;
      scrollToIdx(i, placedRef.current);
      setActive(i);
    }
    placedRef.current = true;
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, slotKey]);

  const onKeyDown = (e) => {
    let next = -1;
    const from = active;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        for (let i = from + (selIdx === from ? 1 : 0); i < slots.length; i++) if (!slots[i].disabled) { next = i; break; }
        break;
      case 'ArrowUp':
      case 'ArrowLeft':
        for (let i = from - (selIdx === from ? 1 : 0); i >= 0; i--) if (!slots[i].disabled) { next = i; break; }
        break;
      case 'Home':
        next = nearestEnabled(0, 1);
        break;
      case 'End':
        next = nearestEnabled(slots.length - 1, -1);
        break;
      case 'PageDown':
        next = nearestEnabled(Math.min(slots.length - 1, from + 4), 1);
        break;
      case 'PageUp':
        next = nearestEnabled(Math.max(0, from - 4), -1);
        break;
      case 'Enter':
      case ' ':
        next = nearestEnabled(from);
        break;
      default:
        return;
    }
    e.preventDefault();
    if (next < 0) return;
    userRef.current = false;
    scrollToIdx(next);
    pick(next);
  };

  const userMoves = () => {
    userRef.current = true;
  };

  const centered = slots[active];
  const period = centered ? periodOf(centered.hour) : null;
  const picked = selIdx >= 0 && selIdx === active;
  // Empty rows fill the well above the first time and below the last, so the first can sit in the band.
  const ghosts = useMemo(() => {
    const n = slots.length ? GHOSTS : 0;
    return { top: Array.from({ length: n }), end: Array.from({ length: n }) };
  }, [slots]);

  return (
    <div className={clsx('hw', picked && 'is-picked')} style={{ '--hw-row': `${ROW}px`, '--hw-rows': VISIBLE }}>
      <div className="hw-frame">
        <span ref={bandRef} className="hw-band" aria-hidden="true" />
        {/* Part of the day for the middle row, always inside the band so nothing shifts when a time is picked. */}
        <span className="hw-period" aria-hidden="true">
          {period?.label}
        </span>
        <ul
          ref={scRef}
          className="hw-scroller"
          role="listbox"
          tabIndex={0}
          aria-label={label}
          aria-activedescendant={slots.length ? optId(active) : undefined}
          aria-describedby={`${uid}-help`}
          onScroll={onScroll}
          onPointerDown={userMoves}
          onTouchStart={userMoves}
          onWheel={userMoves}
          onKeyDown={onKeyDown}
        >
          {ghosts.top.map((_, k) => (
            <li
              key={`g-top-${k}`}
              ref={(el) => {
                ghostRef.current[k] = el;
              }}
              className="hw-row hw-ghost"
              role="presentation"
              aria-hidden="true"
            />
          ))}
          {slots.map((s, i) => (
            <li
              key={s.hour}
              id={optId(i)}
              ref={(el) => {
                rowsRef.current[i] = el;
              }}
              role="option"
              aria-selected={s.hour === value && !s.disabled}
              aria-disabled={s.disabled || undefined}
              aria-label={`${rangeLabel(s.hour, s.end)}${s.disabled ? (s.reason === 'closing' ? ', past closing' : ', taken') : ''}${s.few ? ', last studio left' : ''}`}
              className={clsx('hw-row', s.disabled && 'is-off', i === active && 'is-center')}
              onClick={() => {
                if (s.disabled) return;
                userRef.current = false;
                scrollToIdx(i);
                pick(i);
              }}
            >
              <span className="tnum">{hourLabel(s.hour)}</span>
              {s.disabled && <span className="hw-tag">{s.reason === 'closing' ? 'closed' : 'taken'}</span>}
              {!s.disabled && s.few && <span className="bk-left is-last">1 left</span>}
            </li>
          ))}
          {ghosts.end.map((_, k) => (
            <li
              key={`g-end-${k}`}
              ref={(el) => {
                ghostRef.current[GHOSTS + k] = el;
              }}
              className="hw-row hw-ghost"
              role="presentation"
              aria-hidden="true"
            />
          ))}
        </ul>
      </div>
      <p id={`${uid}-help`} className="sr-only">
        Use the up and down arrow keys to choose a start time. Times that are taken are skipped.
      </p>
    </div>
  );
}
