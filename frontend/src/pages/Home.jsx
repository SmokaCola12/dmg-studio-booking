import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarClock, CalendarDays, MessageCircle, Navigation, Phone } from 'lucide-react';
import { site, SHOW_HOW_TO_GUIDE } from '../config/site.js';
import { useSite, useStudioInfo, useGallery, useCopy } from '../lib/site-data.jsx';
import { useAvailability } from '../lib/useAvailability.js';
import { Calendar } from '../components/Calendar.jsx';
import { DayView } from '../components/DayView.jsx';
import { BookingCard } from '../components/BookingCard.jsx';
import { Gallery } from '../components/Gallery.jsx';
import { HowToBook } from '../components/HowToBook.jsx';
import { PromoPopup } from '../components/PromoPopup.jsx';
import { RepairSection } from '../components/RepairPromo.jsx';
import { addDays, dateLabel, hourLabel, hoursSentence, relativeDay, rangeLabel } from '../lib/format.js';
import { bufferMinutes, promoText, withBufferClips } from '../lib/schedule.js';

/** "Room A is open until 6 PM" style summary of the current hour, for today only. */
function nowSummary(rooms, avail, settings) {
  if (!avail || avail.date !== avail.now.date) return null;
  const now = avail.now.hour + avail.now.minute / 60;
  if (now < settings.open_hour) return `Opens at ${hourLabel(settings.open_hour)} today.`;
  if (now >= settings.close_hour) return 'Closed for today. Book a slot for tomorrow.';
  const parts = rooms.map((room) => {
    const busy = avail.rooms.find((r) => r.id === room.id)?.busy || [];
    const current = busy.find((b) => now >= b.start && now < b.end);
    if (current) return `${room.name} is in use until ${hourLabel(current.end)}`;
    // Right after a booking the room is being cleaned and can't be started yet.
    const cleaning = busy.find((b) => b.kind !== 'block' && b.bufferEnd && now >= b.end && now < b.bufferEnd);
    if (cleaning) return `${room.name} is being cleaned until ${hourLabel(cleaning.bufferEnd)}`;
    const next = busy.filter((b) => b.start > now).sort((a, b) => a.start - b.start)[0];
    return `${room.name} is open${next ? ` until ${hourLabel(next.start)}` : ' for the rest of the day'}`;
  });
  return `Right now: ${parts.join('. ')}.`;
}

export default function Home() {
  const { data: siteData, status } = useSite();
  const info = useStudioInfo();
  const { text: t, faqs, rules } = useCopy();
  const photos = useGallery();
  const navigate = useNavigate();
  const today = siteData?.now.date;
  const [date, setDate] = useState(null);
  const [calOpen, setCalOpen] = useState(false);
  const shownDate = date || today;
  const { data: avail, error: availError } = useAvailability(shownDate);

  const settings = siteData?.settings;
  const rooms = siteData?.rooms || [];
  const showFaq = settings ? settings.show_faq !== false : false; // hidden until the site data says otherwise, so it never flashes

  // The tour no longer opens by itself on Home; "How to book" on the board still opens it.
  const [tourOpen, setTourOpen] = useState(false);

  const items = useMemo(() => {
    if (!avail) return {};
    return Object.fromEntries(
      avail.rooms.map((r) => [
        r.id,
        withBufferClips(
          r.busy.map((b, i) => ({
            ...b,
            id: b.id ?? `${b.kind}-${i}`,
            label: b.kind === 'block' ? 'Closed' : 'Booked',
            sub: rangeLabel(b.start, b.end),
          })),
          bufferMinutes(siteData?.settings)
        ),
      ])
    );
  }, [avail, siteData]);

  const isToday = avail && avail.date === avail.now.date;
  const nowHour = isToday ? avail.now.hour + avail.now.minute / 60 : null;
  const earliest = avail?.window?.open ? avail.window.earliest : avail ? settings?.close_hour : null;
  const promo = promoText(settings);

  const startBooking = (room, hour) => {
    navigate(`/book?room=${room.id}&date=${shownDate}&start=${hour}`);
  };

  return (
    <>
      <HowToBook open={tourOpen} onOpenChange={setTourOpen} hideKey="home" />
      <section className="hero" aria-labelledby="hero-title">
        <div className="wrap">
          <div className="hero-intro">
            <p className="hero-kicker label">
              <i className="rec-dot" aria-hidden="true" /> {t['home.heroKicker']}
            </p>
            <h1 id="hero-title" className="hero-title">
              {t['home.heroTitle']}
            </h1>
            <p className="hero-lead">
              {t['home.heroLead']} <strong>{t['home.heroLeadStrong']}</strong>.
            </p>
          </div>

          {/* The offer pops up once per visit, then lives as a small chip right under the heading. */}
          {promo && (
            <PromoPopup
              text={promo}
              note={t['home.promoNote']}
              buy={settings.promo_buy_hours}
              free={settings.promo_free_hours}
            />
          )}

          {settings && rooms.length > 0 && today && <BookingCard rooms={rooms} settings={settings} today={today} />}

          <div className="hero-board">
            <div className="board-bar">
              <div>
                <h2 className="board-title">
                  {shownDate ? `${relativeDay(shownDate, today)}${shownDate !== today ? '' : `, ${dateLabel(shownDate)}`}` : 'Today'}
                </h2>
                <p className="board-status" aria-live="polite">
                  {(avail && settings && nowSummary(rooms, avail, settings)) ||
                    (avail && !avail.window.open ? avail.window.reason : t['home.boardHint'])}
                </p>
              </div>
              {today && (
                <div className="day-switch" role="group" aria-label="Choose a day">
                  {[0, 1, 2].map((n) => {
                    const d = addDays(today, n);
                    return (
                      <button
                        key={d}
                        type="button"
                        className="day-btn"
                        aria-pressed={shownDate === d}
                        onClick={() => setDate(d)}
                      >
                        {n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : dateLabel(d).split(',')[0]}
                      </button>
                    );
                  })}
                  {(() => {
                    const custom = shownDate && addDays(today, 2) < shownDate;
                    return (
                      <button
                        type="button"
                        className="day-btn"
                        aria-pressed={custom}
                        onClick={() => setCalOpen(true)}
                      >
                        <CalendarDays aria-hidden="true" />
                        {custom ? dateLabel(shownDate) : 'Other date'}
                      </button>
                    );
                  })()}
                  {calOpen && (
                    <Calendar
                      value={shownDate}
                      min={today}
                      max={settings ? addDays(today, settings.max_days_ahead) : undefined}
                      closedWeekdays={settings?.closed_weekdays}
                      onPick={(d) => {
                        setDate(d);
                        setCalOpen(false);
                      }}
                      onClose={() => setCalOpen(false)}
                    />
                  )}
                </div>
              )}
            </div>

            {status === 'error' || availError ? (
              <div className="board-empty">
                <p>The schedule didn’t load. Check your connection, then refresh the page.</p>
              </div>
            ) : siteData && rooms.length === 0 ? (
              <div className="board-empty">
                <p>The schedule shows up here once studios are added.</p>
              </div>
            ) : !siteData || !avail ? (
              <div className="board-skeleton" aria-label="Loading schedule">
                {[0, 1].map((i) => (
                  <div key={i} className="skeleton" />
                ))}
              </div>
            ) : (
              <DayView
                isPublic
                onHelp={SHOW_HOW_TO_GUIDE ? () => setTourOpen(true) : undefined}
                rooms={rooms}
                openHour={settings.open_hour}
                closeHour={settings.close_hour}
                settings={settings}
                items={items}
                nowHour={nowHour}
                earliest={earliest}
                onSelectFree={startBooking}
                intro
              />
            )}
            <Link className="resched-nudge" to="/check">
              <CalendarClock aria-hidden="true" /> {t['home.rescheduleNudge']}
            </Link>
          </div>
        </div>
      </section>

      <section className="section section-alt" aria-labelledby="gallery-title">
        <div className="wrap">
          <div className="section-head">
            <h2 id="gallery-title" className="section-title">{t['home.galleryTitle']}</h2>
          </div>
          <Gallery
            items={
              photos.length > 0
                ? photos.map((g) => ({ key: g.id ?? g.src, src: g.src, alt: g.alt }))
                : site.defaultGallery
            }
          />
          <div className="backline">
            <h3 className="backline-title">{site.backlineTitle}</h3>
            <dl className="backline-list">
              {site.backline.map((b) => (
                <div key={b.what} className="backline-row">
                  <dt>{b.what}</dt>
                  <dd>{b.gear}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <RepairSection />

      <section className="section section-alt" aria-labelledby="rules-title">
        <div className={showFaq ? 'wrap two-col' : 'wrap two-col two-col--one'}>
          <div>
            <h2 id="rules-title" className="section-title">{t['home.rulesTitle']}</h2>
            <ul className="rules">
              {rules.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
              {settings && (
                <li>
                  You may cancel your booking online, or send a request to reschedule, up to {settings.cancel_cutoff_hours} hours before your scheduled session using your booking code and registered mobile number. A reschedule is confirmed by the studio; your current time stays until then.
                </li>
              )}
            </ul>
          </div>
          {showFaq && (
            <div>
              <h2 className="section-title">{t['home.faqTitle']}</h2>
              <div className="faq">
                {faqs.map((f, i) => (
                  <details key={i}>
                    <summary>{f.q}</summary>
                    <p>{f.a}</p>
                  </details>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="section" id="visit" aria-labelledby="visit-title">
        <div className="wrap visit">
          <div className="visit-info">
            <h2 id="visit-title" className="section-title">{t['home.visitTitle']}</h2>
            <address className="visit-address">
              {info.address
                .filter((l) => !/^https?:\/\//i.test(l.trim()))
                .map((l, i) => (
                  <span key={i} className="block">
                    {l}
                  </span>
                ))}
            </address>
            {info.landmark && <p className="visit-landmark">{info.landmark}</p>}
            {settings && <p className="visit-hours">{hoursSentence(settings)}.</p>}
            <div className="visit-actions">
              <a className="btn btn-dark" href={site.mapsLink} target="_blank" rel="noreferrer">
                <Navigation /> {t['home.directionsBtn']}
              </a>
              <a className="btn btn-outline" href={`tel:${info.phone.replace(/\s/g, '')}`}>
                <Phone /> {t['home.callBtn']}
              </a>
              <a className="btn btn-outline" href={info.messenger} target="_blank" rel="noreferrer">
                <MessageCircle /> {t['home.messengerBtn']}
              </a>
            </div>
          </div>
          <div className="visit-map">
            <iframe
              title={`Map showing ${site.name}`}
              src={`https://www.google.com/maps?q=${encodeURIComponent(info.mapsQuery)}&output=embed`}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
            {/* Covers Google's own info card so "Open in Maps" always goes to the studio's saved Google Maps link. */}
            <a className="map-card" href={site.mapsLink} target="_blank" rel="noreferrer">
              <strong>{site.name}</strong>
              <span>{[...info.address].reverse().find((l) => !/^https?:\/\//i.test(l.trim())) || ''}</span>
              <span className="map-card-btn">Open in Maps</span>
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
