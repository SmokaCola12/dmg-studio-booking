import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import NumberFlow from '@number-flow/react';
import { Clock, MapPin } from 'lucide-react';
import { site, SHOW_BOOKING_CARD_HEADER } from '../config/site.js';
import { useCopy, useStudioInfo } from '../lib/site-data.jsx';
import { useAvailability } from '../lib/useAvailability.js';
import { useMonthAvailability } from '../lib/useMonthAvailability.js';
import { startOptions } from '../lib/schedule.js';
import { addDays, dateLabel, hoursSentence, hoursText, peso, rangeLabel } from '../lib/format.js';
import { MonthCalendar } from './MonthCalendar.jsx';
import { SlotGrid, glideTo } from './SlotGrid.jsx';
import { NoTimesHelp } from './NoTimesHelp.jsx';

/**
 * The plain booking card at the top of Home: room, hours, date, start time, then /book.
 * `today` must come from the server (siteData.now.date), never the browser clock.
 */
export function BookingCard({ rooms, settings, today }) {
  const navigate = useNavigate();
  const info = useStudioInfo();
  const { text: t } = useCopy();
  const [roomId, setRoomId] = useState(rooms[0]?.id);
  const [hours, setHours] = useState(
    Math.min(Math.max(settings.promo_enabled ? settings.promo_buy_hours : settings.min_hours, settings.min_hours), settings.max_hours),
  );
  const [date, setDate] = useState(null);
  const [start, setStart] = useState(null);
  const [month, setMonth] = useState(today.slice(0, 7));
  const timesRef = useRef(null);
  const footRef = useRef(null);

  const shownDate = date || today;
  const maxDate = addDays(today, settings.max_days_ahead);
  const room = rooms.find((r) => r.id === roomId) || rooms[0];

  const { data: monthData, error: monthError, loading: monthLoading } = useMonthAvailability(month);
  const { data: avail, error: availError, loading: availLoading, reload } = useAvailability(shownDate);

  const dayMap = useMemo(() => Object.fromEntries((monthData?.days || []).map((d) => [d.date, d])), [monthData]);

  // Start rows for the chosen room (past ones dropped): whether the chosen hours fit, plus how many rooms fit each one.
  // The desktop grid shows only the ones that fit; the phone wheel shows the rest dimmed.
  const startRows = useMemo(() => {
    if (!avail || avail.date !== shownDate || !room) return null;
    const perRoom = rooms.map((r) => ({
      id: r.id,
      opts: startOptions({
        busy: avail.rooms.find((x) => x.id === r.id)?.busy || [],
        settings,
        window: avail.window,
        paidHours: hours,
      }),
    }));
    const mine = perRoom.find((p) => p.id === room.id)?.opts || [];
    return mine
      .filter((o) => !o.past)
      .map((o) => ({
        hour: o.hour,
        ok: o.ok,
        reason: o.reason,
        free: o.freeHours,
        left: perRoom.filter((p) => p.opts.find((x) => x.hour === o.hour)?.ok).length,
      }));
  }, [avail, shownDate, room, rooms, settings, hours]);
  const chips = startRows ? startRows.filter((c) => c.ok) : null;

  // A picked start only counts while it is still offered (room, hours or date changed, or it got taken).
  const chosen = chips?.find((c) => c.hour === start) || null;
  const total = room ? room.hourlyRate * hours : 0;
  const dayInfo = dayMap[shownDate];
  const closedReason = avail?.window && !avail.window.open ? avail.window.reason : dayInfo?.status === 'closed' ? dayInfo.reason : '';

  const hourChoices = Array.from({ length: settings.max_hours - settings.min_hours + 1 }, (_, i) => settings.min_hours + i);

  const book = () => {
    if (!chosen || !room) return;
    navigate(`/book?room=${room.id}&date=${shownDate}&hours=${hours}&start=${chosen.hour}`);
  };

  return (
    <section className="bk" aria-labelledby="bk-title">
      {SHOW_BOOKING_CARD_HEADER ? (
        <header className="bk-head">
          <h2 id="bk-title" className="bk-title">{site.name}</h2>
          <p className="bk-desc">{t['home.intro']}</p>
        </header>
      ) : (
        <h2 id="bk-title" className="sr-only">{site.name}</h2>
      )}

      <dl className="bk-facts">
        <div>
          <dt className="sr-only">Hours</dt>
          <dd><Clock aria-hidden="true" /> {hoursSentence(settings)}</dd>
        </div>
        <div>
          <dt className="sr-only">Location</dt>
          <dd>
            <MapPin aria-hidden="true" />{' '}
            <a href={site.mapsLink} target="_blank" rel="noreferrer">
              {[...info.address].reverse().find((l) => !/^https?:\/\//i.test(l.trim())) || 'Find us on the map'}
            </a>
          </dd>
        </div>
      </dl>

      <div className="bk-options">
        <div className="bk-opt">
          <span className={rooms.length > 1 ? 'label' : 'sr-only'} id="bk-room-label">Studio</span>
          <div className="bk-chips" role="radiogroup" aria-labelledby="bk-room-label">
            {rooms.map((r) => (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={r.id === room?.id}
                className="bk-chip"
                onClick={() => setRoomId(r.id)}
              >
                {r.name} <small className="tnum">{peso(r.hourlyRate)}/hr</small>
              </button>
            ))}
          </div>
        </div>
        <div className="bk-opt">
          <span className="label" id="bk-hours-label">Select Your Booking Duration</span>
          <div className="bk-chips" role="radiogroup" aria-labelledby="bk-hours-label">
            {hourChoices.map((h) => (
              <button
                key={h}
                type="button"
                role="radio"
                aria-checked={h === hours}
                aria-label={hoursText(h)}
                className="bk-chip bk-chip--narrow"
                onClick={() => setHours(h)}
              >
                {h} {h === 1 ? 'hr' : 'hrs'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="bk-pick">
        <div className="bk-cal">
          <MonthCalendar
            month={month}
            onMonthChange={setMonth}
            value={shownDate}
            min={today}
            max={maxDate}
            closedWeekdays={settings.closed_weekdays}
            days={dayMap}
            loading={monthLoading}
            onPick={(d) => {
              setDate(d);
              setStart(null);
              // Guide the eye: once a date is picked, the times are next.
              if (window.matchMedia('(max-width: 759px)').matches) glideTo(timesRef.current, 'start');
            }}
          />
          {monthError && <p className="bk-note" role="alert">{monthError.message} Days may show as open when they are not.</p>}
        </div>

        <div className="bk-times" ref={timesRef}>
          <h3 className="bk-day" aria-live="polite">{dateLabel(shownDate, { long: true })}</h3>
          {availError && !chips ? (
            <div className="bk-note" role="alert">
              {availError.message}{' '}
              <button type="button" className="bk-link" onClick={() => reload()}>Try again</button>
            </div>
          ) : !chips ? (
            <div className="bk-slots" aria-label="Loading times">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton bk-slot-skel" />
              ))}
            </div>
          ) : closedReason || chips.length === 0 ? (
            <NoTimesHelp
              avail={avail}
              rooms={rooms}
              room={room}
              settings={settings}
              hours={hours}
              date={shownDate}
              maxDate={maxDate}
              closedReason={closedReason}
              onPickHours={(h, s) => {
                setHours(h);
                setStart(s);
              }}
              onPickRoom={(id, s) => {
                setRoomId(id);
                setStart(s);
              }}
              onPickDate={(d, s) => {
                setDate(d);
                setMonth(d.slice(0, 7));
                setStart(s);
              }}
            />
          ) : (
            <SlotGrid
              slots={startRows.map((c) => ({
                hour: c.hour,
                end: c.hour + hours,
                disabled: !c.ok,
                reason: c.reason,
                few: rooms.length > 1 && c.ok && c.left === 1,
              }))}
              value={start}
              onChange={(h) => {
                setStart(h);
                // Bring "Book now" into view only when it is off screen: the phone wheel picks as it spins.
                const r = footRef.current?.getBoundingClientRect();
                if (r && (r.bottom > window.innerHeight || r.top < 0)) glideTo(footRef.current, 'end');
              }}
            />
          )}
          <p id="bk-hint" className={clsx('bk-hint', chosen && 'is-ready')} aria-live="polite">
            {chosen
              ? // The date is in the heading above; the studio only needs naming when there is more than one.
                `${rooms.length > 1 ? `${room.name}, ` : ''}${rangeLabel(chosen.hour, chosen.hour + hours + chosen.free)}${
                  chosen.free > 0 ? ` (${hoursText(hours)} + ${hoursText(chosen.free)} free)` : ''
                } · `
              : 'Select a preferred time to continue'}
            {chosen && (
              <span className="price-amount">
                <span className="peso-sign">₱</span>
                <NumberFlow className="tnum" value={total} locales="en-PH" format={{ maximumFractionDigits: 0 }} />
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="bk-foot" ref={footRef}>
        <button type="button" className="btn btn-primary btn-lg btn-block" disabled={!chosen} aria-describedby="bk-hint" onClick={book}>
          Book now
        </button>
      </div>
    </section>
  );
}
