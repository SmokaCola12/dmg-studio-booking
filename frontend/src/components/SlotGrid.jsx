import { hourLabel, rangeLabel } from '../lib/format.js';

const GROUPS = [
  { key: 'morning', label: 'Morning', test: (h) => h < 12 },
  { key: 'afternoon', label: 'Afternoon', test: (h) => h >= 12 && h < 17 },
  { key: 'evening', label: 'Evening', test: (h) => h >= 17 },
];

/** Smooth scroll that respects reduced motion. Waits a frame so layout has settled. */
export function glideTo(el, block = 'center') {
  if (!el) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(() => el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block }));
}

/**
 * Start-time picker. Slots are grouped (morning, afternoon, evening) and show only the start time;
 * the end time appears once a slot is picked. `slots` is [{ hour, end }].
 */
export function SlotGrid({ slots, value, onChange }) {
  return (
    <div className="slot-groups" role="radiogroup" aria-label="Start time">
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
                  aria-checked={s.hour === value}
                  aria-label={rangeLabel(s.hour, s.end)}
                  className="bk-slot"
                  onClick={() => onChange(s.hour)}
                >
                  <span className="tnum">{hourLabel(s.hour)}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
