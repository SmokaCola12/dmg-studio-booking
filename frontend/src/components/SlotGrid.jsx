import { useState, useSyncExternalStore } from 'react';
import clsx from 'clsx';
import { hourLabel, rangeLabel } from '../lib/format.js';
import { HourWheel } from './HourWheel.jsx';

const GROUPS = [
  { key: 'morning', label: 'Morning', test: (h) => h < 12 },
  { key: 'afternoon', label: 'Afternoon', test: (h) => h >= 12 && h < 18 },
  { key: 'evening', label: 'Evening', test: (h) => h >= 18 },
];

/** Phones can swap the list for the hour wheel. */
export const WHEEL_QUERY = '(max-width: 640px)';
const VIEW_KEY = 'dmg.timeView';

/** Live media query match (re-renders when it flips). */
export function useMedia(query) {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query);
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}

function readView() {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'wheel';
  } catch {
    return 'wheel';
  }
}

/** Smooth scroll that respects reduced motion. Waits a frame so layout has settled. */
export function glideTo(el, block = 'center') {
  if (!el) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(() => el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block }));
}

/** Why a start time can't be picked, in two words. */
const takenText = (s) => (s.reason === 'closing' ? 'Past closing' : 'Taken');

/**
 * Start-time picker. `slots` is [{ hour, end, disabled?, reason?, few? }].
 * The list (desktop, and on phones when chosen): buttons grouped by morning, afternoon and evening; taken times stay in place,
 * dimmed and marked "Taken", so it is clear at a glance what is left. The end time appears once a slot is picked.
 * Phones (max-width 640px) default to the iOS-style hour wheel over the same slots, with a Wheel | List switch;
 * the choice is remembered on this device. `few` marks a time where only one studio is left.
 */
export function SlotGrid({ slots, value, onChange, label = 'Start time' }) {
  const phone = useMedia(WHEEL_QUERY);
  const [view, setView] = useState(readView);
  const choose = (v) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  };
  const wheel = phone && view === 'wheel';

  return (
    <div className="slot-picker">
      {phone && (
        <div
          className="segmented time-view-toggle"
          role="radiogroup"
          aria-label="Show times as"
          onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
            e.preventDefault();
            const next = view === 'wheel' ? 'list' : 'wheel';
            choose(next);
            e.currentTarget.querySelector(`[data-view="${next}"]`)?.focus();
          }}
        >
          {[
            ['wheel', 'Wheel'],
            ['list', 'List'],
          ].map(([v, text]) => (
            <button
              key={v}
              type="button"
              role="radio"
              data-view={v}
              aria-checked={view === v}
              tabIndex={view === v ? 0 : -1}
              onClick={() => choose(v)}
            >
              {text}
            </button>
          ))}
        </div>
      )}

      {wheel ? (
        <HourWheel slots={slots} value={value} onChange={onChange} label={label} />
      ) : (
        <div className="slot-groups" role="radiogroup" aria-label={label}>
          {GROUPS.map((g) => {
            const list = slots.filter((s) => g.test(s.hour));
            if (!list.length) return null;
            return (
              <div className="slot-group" key={g.key}>
                <p className="slot-group-title">{g.label}</p>
                <div className="bk-slots">
                  {list.map((s) => (
                    <button
                      key={s.hour}
                      type="button"
                      role="radio"
                      aria-checked={!s.disabled && s.hour === value}
                      aria-disabled={s.disabled || undefined}
                      disabled={s.disabled}
                      aria-label={`${rangeLabel(s.hour, s.end)}${s.disabled ? `, ${takenText(s).toLowerCase()}` : ''}${
                        s.few ? ', last studio left' : ''
                      }`}
                      className={clsx('bk-slot', s.disabled && 'is-taken', s.few && 'is-few')}
                      onClick={() => !s.disabled && onChange(s.hour)}
                    >
                      <span className="tnum">{hourLabel(s.hour)}</span>
                      {s.disabled && (
                        <span className="bk-slot-taken" aria-hidden="true">
                          {takenText(s)}
                        </span>
                      )}
                      {!s.disabled && s.few && (
                        <span className="bk-left is-last" aria-hidden="true">
                          1 left
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
