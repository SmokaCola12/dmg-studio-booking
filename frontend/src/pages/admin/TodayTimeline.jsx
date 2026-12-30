import { useEffect, useRef } from 'react';
import { hourLabel, peso, rangeLabel } from '../../lib/format.js';

/** Which signal a clip shows: lit = confirmed, armed = waiting on staff, done = finished. */
function clipState(it) {
  if (it.kind === 'block') return 'block';
  if (it.kind === 'buffer') return 'buffer';
  if (it.status === 'pending' || it.data?.rescheduleRequest?.status === 'pending') return 'armed';
  if (it.status === 'completed' || it.status === 'no_show') return 'done';
  return 'lit';
}

const STATE_WORD = { lit: 'Confirmed', armed: 'Waiting', done: 'Done' };

/**
 * The room's day: one track per studio across the opening hours.
 * Presentational only; clicks go to the handlers Overview already had for the old board.
 */
export function TodayTimeline({ rooms, openHour, closeHour, items, nowHour, onSelectClip, onSelectFree }) {
  const n = Math.max(1, closeHour - openHour);
  const hours = Array.from({ length: n }, (_, i) => openHour + i);
  const frac = (h) => (h - openHour) / n;
  const nowShown = nowHour !== null && nowHour >= openHour && nowHour <= closeHour;
  // Half-hour start cells, like the old board: nothing before now (rounded up to the next :00/:30)
  // and nothing that overlaps a booking, block or cleaning gap. The server checks again on save.
  const cells = Array.from({ length: n * 2 }, (_, i) => openHour + i / 2);
  const pastEnd = nowHour === null ? openHour : Math.ceil(nowHour * 2) / 2;
  const blocked = (roomItems, h) =>
    h < pastEnd ||
    roomItems.some((it) => it.kind !== 'free-bonus' && it.kind !== 'selection' && h < it.end && h + 0.5 > it.start);

  // On a phone the strip scrolls sideways: open it at the current time, not at opening.
  const scrollRef = useRef(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !nowShown || el.scrollWidth <= el.clientWidth) return;
    const label = el.querySelector('.tl-label')?.offsetWidth || 0;
    const x = label + (el.scrollWidth - label) * frac(nowHour) - el.clientWidth / 3;
    el.scrollLeft = Math.max(0, x);
    // Only on first show of a day, not every minute the now line moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openHour, closeHour, nowShown]);

  return (
    <>
      <div className="tl-wrap">
        <div className="tl-scroll" ref={scrollRef}>
          <div className="tl" style={{ '--tl-n': n }}>
            <div className="tl-row tl-row--ruler" aria-hidden="true">
              <div className="tl-label">Studio</div>
              <div className="tl-track">
                {hours.map((h) => (
                  <span key={h} className="tl-tick">
                    {hourLabel(h, { short: true })}
                  </span>
                ))}
              </div>
            </div>
            <div className="tl-body">
              {rooms.map((room) => (
                <div className="tl-row" key={room.id} role="group" aria-label={room.name}>
                  <div className="tl-label">
                    <span className="tl-name">{room.name}</span>
                    {room.hourlyRate != null && <span className="tl-rate">{peso(room.hourlyRate)}/hr</span>}
                  </div>
                  <div className="tl-track">
                    <div className="tl-cells" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
                      {cells.map((h) =>
                        blocked(items[room.id] || [], h) ? (
                          <span key={h} className={`tl-free tl-free--off${h % 1 ? ' tl-free--half' : ''}`} aria-hidden="true" />
                        ) : (
                          <button
                            key={h}
                            type="button"
                            className={`tl-free${h % 1 ? ' tl-free--half' : ''}`}
                            aria-label={`New booking in ${room.name} at ${hourLabel(h)}`}
                            onClick={() => onSelectFree(room, h)}
                          />
                        )
                      )}
                    </div>
                    {(items[room.id] || []).map((it) => {
                      const state = clipState(it);
                      const start = Math.max(it.start, openHour);
                      const end = Math.min(it.end, closeHour);
                      if (end <= start) return null;
                      const style = { '--l': frac(start), '--w': frac(end) - frac(start) };
                      if (state === 'block' || state === 'buffer') {
                        return (
                          <div key={it.id} className={`tl-clip tl-clip--${state}`} style={style} title={it.label}>
                            <span className="tl-clip-name">{state === 'buffer' ? 'Clean' : it.label}</span>
                          </div>
                        );
                      }
                      return (
                        <button
                          key={it.id}
                          type="button"
                          className={`tl-clip tl-clip--${state}`}
                          style={style}
                          onClick={() => onSelectClip(it)}
                          aria-label={`${STATE_WORD[state]}: ${it.label}, ${it.sub}`}
                        >
                          <span className="tl-clip-name">{it.label}</span>
                          <span className="tl-clip-sub">
                            {state === 'armed' ? 'WAITING · ' : ''}
                            {it.sub || rangeLabel(it.start, it.end)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {nowShown && <div className="tl-now" style={{ left: `calc((100% - var(--tl-label)) * ${frac(nowHour)})` }} aria-hidden="true" />}
            </div>
          </div>
        </div>
      </div>
      <ul className="tl-key" aria-label="How to read the timeline">
        <li>
          <i className="k-lit" aria-hidden="true" /> Confirmed
        </li>
        <li>
          <i className="k-armed" aria-hidden="true" /> Waiting for you
        </li>
        <li>
          <i className="k-free" aria-hidden="true" /> Free, tap to book
        </li>
        <li>
          <i className="k-warn" aria-hidden="true" /> Cleaning
        </li>
        <li>
          <i className="k-block" aria-hidden="true" /> Blocked
        </li>
      </ul>
    </>
  );
}
