import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { weekdayOf } from '../lib/format.js';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const pad = (n) => String(n).padStart(2, '0');

/**
 * Small month calendar in a centered sheet. Days outside min/max or on closed weekdays are greyed out.
 * Dates are 'YYYY-MM-DD' strings.
 */
export function Calendar({ value, min, max, closedWeekdays = [], onPick, onClose }) {
  const start = value || min;
  const [ym, setYm] = useState([Number(start.slice(0, 4)), Number(start.slice(5, 7))]);
  const [y, m] = ym;

  const sheet = useRef(null);

  useEffect(() => {
    // The sheet sits inside #main, so #main can't be made inert; cycle Tab inside the dialog instead.
    const onKey = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'Tab') {
        const btns = Array.from(sheet.current?.querySelectorAll('button:not(:disabled)') || []);
        if (!btns.length) return;
        const i = btns.indexOf(document.activeElement);
        if (i === -1 || (e.shiftKey && i === 0) || (!e.shiftKey && i === btns.length - 1)) {
          e.preventDefault();
          btns[e.shiftKey ? btns.length - 1 : 0].focus({ preventScroll: true });
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // On open: lock page scroll and move focus to the chosen day (or today); on close give focus back to the opener.
  useEffect(() => {
    const opener = document.activeElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const target = sheet.current?.querySelector('.cal-day--on:not(:disabled)') || sheet.current?.querySelector('.cal-day--today:not(:disabled)') || sheet.current?.querySelector('.cal-day:not(:disabled)');
    target?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prev;
      if (opener instanceof HTMLElement && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, []);

  const first = `${y}-${pad(m)}-01`;
  const blanks = weekdayOf(first);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const monthName = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-PH', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  const canPrev = first > min.slice(0, 7) + '-01';
  const canNext = max ? `${y}-${pad(m)}-${pad(count)}` < max : true;
  const go = (n) => setYm(([yy, mm]) => {
    const t = new Date(Date.UTC(yy, mm - 1 + n, 1));
    return [t.getUTCFullYear(), t.getUTCMonth() + 1];
  });

  return (
    <div className="cal-backdrop" onClick={onClose}>
      <div className="cal" ref={sheet} role="dialog" aria-modal="true" aria-label="Pick a date" onClick={(e) => e.stopPropagation()}>
        <div className="cal-head">
          <button type="button" className="cal-nav" aria-label="Previous month" disabled={!canPrev} onClick={() => go(-1)}>
            <ChevronLeft aria-hidden="true" />
          </button>
          <strong className="cal-month">{monthName}</strong>
          <button type="button" className="cal-nav" aria-label="Next month" disabled={!canNext} onClick={() => go(1)}>
            <ChevronRight aria-hidden="true" />
          </button>
          <button type="button" className="cal-nav" aria-label="Close" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </div>
        <div className="cal-grid">
          {WEEKDAYS.map((w) => (
            <span key={w} className="cal-wd" aria-hidden="true">
              {w}
            </span>
          ))}
          {Array.from({ length: blanks }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {Array.from({ length: count }, (_, i) => {
            const d = `${y}-${pad(m)}-${pad(i + 1)}`;
            const off = d < min || (max && d > max) || closedWeekdays.includes(weekdayOf(d));
            return (
              <button
                key={d}
                type="button"
                className={clsx('cal-day', d === value && 'cal-day--on', d === min && 'cal-day--today')}
                disabled={off}
                aria-label={new Date(Date.UTC(y, m - 1, i + 1)).toLocaleDateString('en-PH', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' })}
                aria-pressed={d === value}
                onClick={() => onPick(d)}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <p className="cal-note">Greyed days can't be booked.</p>
      </div>
    </div>
  );
}
