import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { startOptions } from '../lib/schedule.js';
import { addDays, dateLabel, hourLabel, hoursText } from '../lib/format.js';

const LOOK_AHEAD_DAYS = 14;
const MAX_TIMES = 4;

const openStarts = (busy, settings, window, paidHours) =>
  startOptions({ busy, settings, window, paidHours }).filter((o) => o.ok && !o.past);

/**
 * Shown when the picked day has no start time for the picked hours (or the studio is closed that day).
 * Suggests, in order: shorter sessions that still fit that day, another studio that day, and the next
 * day that fits the picked hours. If none of those exist, says so.
 */
export function NoTimesHelp({ avail, rooms, room, settings, hours, date, maxDate, closedReason, onPickHours, onPickRoom, onPickDate }) {
  // Same day, same studio, fewer hours: the longest that still fits, with its first few start times.
  const shorter = useMemo(() => {
    if (closedReason || !avail?.window?.open) return null;
    const busy = avail.rooms.find((r) => r.id === room.id)?.busy || [];
    for (let h = hours - 1; h >= settings.min_hours; h--) {
      const opts = openStarts(busy, settings, avail.window, h);
      if (opts.length) return { hours: h, starts: opts.slice(0, MAX_TIMES).map((o) => o.hour) };
    }
    return null;
  }, [avail, room, settings, hours, closedReason]);

  // Same day, same hours, another studio.
  const otherRoom = useMemo(() => {
    if (closedReason || !avail?.window?.open) return null;
    for (const r of rooms) {
      if (r.id === room.id) continue;
      const busy = avail.rooms.find((x) => x.id === r.id)?.busy || [];
      const opts = openStarts(busy, settings, avail.window, hours);
      if (opts.length) return { room: r, start: opts[0].hour };
    }
    return null;
  }, [avail, rooms, room, settings, hours, closedReason]);

  // The next day (within two weeks and the booking window) that fits the picked hours in this studio.
  const [nextDay, setNextDay] = useState({ status: 'loading' });
  useEffect(() => {
    let live = true;
    setNextDay({ status: 'loading' });
    (async () => {
      for (let i = 1; i <= LOOK_AHEAD_DAYS; i++) {
        const d = addDays(date, i);
        if (d > maxDate) break;
        try {
          const day = await api.availability(d);
          if (!live) return;
          const busy = day.rooms.find((r) => r.id === room.id)?.busy || [];
          const opts = openStarts(busy, settings, day.window, hours);
          if (opts.length) {
            setNextDay({ status: 'found', date: d, start: opts[0].hour, count: opts.length });
            return;
          }
        } catch {
          if (live) setNextDay({ status: 'error' });
          return;
        }
      }
      if (live) setNextDay({ status: 'none' });
    })();
    return () => {
      live = false;
    };
  }, [date, maxDate, room, settings, hours]);

  const nothingAtAll = !shorter && !otherRoom && nextDay.status === 'none';
  const lastDay = addDays(date, LOOK_AHEAD_DAYS) < maxDate ? addDays(date, LOOK_AHEAD_DAYS) : maxDate;

  return (
    <div className="ntx" aria-live="polite">
      <p className="bk-empty">
        {closedReason
          ? `${closedReason}`
          : `Nothing open for ${hoursText(hours)}${rooms.length > 1 ? ` in ${room.name}` : ''} on this day.`}
      </p>

      {shorter && (
        <div className="ntx-group">
          <p className="ntx-label">{hoursText(shorter.hours)} still fits this day</p>
          <div className="ntx-chips">
            {shorter.starts.map((h) => (
              <button key={h} type="button" className="bk-chip" onClick={() => onPickHours(shorter.hours, h)}>
                {hourLabel(h)}
              </button>
            ))}
          </div>
        </div>
      )}

      {otherRoom && (
        <div className="ntx-group">
          <p className="ntx-label">{otherRoom.room.name} is open for {hoursText(hours)}</p>
          <div className="ntx-chips">
            <button type="button" className="bk-chip" onClick={() => onPickRoom(otherRoom.room.id, otherRoom.start)}>
              From {hourLabel(otherRoom.start)}
            </button>
          </div>
        </div>
      )}

      {nextDay.status === 'loading' && <p className="ntx-label ntx-wait">Looking for the next open day…</p>}
      {nextDay.status === 'found' && (
        <div className="ntx-group">
          <p className="ntx-label">Next day open for {hoursText(hours)}</p>
          <div className="ntx-chips">
            <button type="button" className="bk-chip" onClick={() => onPickDate(nextDay.date, nextDay.start)}>
              {dateLabel(nextDay.date)}, from {hourLabel(nextDay.start)}
            </button>
          </div>
        </div>
      )}

      {nothingAtAll && (
        <p className="ntx-none">
          No open time for {hoursText(hours)} until {dateLabel(lastDay)}. Message the studio and we will try to fit you in.
        </p>
      )}
    </div>
  );
}
