import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, MapPin, Phone, Mail, MessageCircle, Ticket, Wrench } from 'lucide-react';
import { site } from '../config/site.js';
import { useCopy, useStudioInfo } from '../lib/site-data.jsx';
import { openRepairPromo } from './RepairPromo.jsx';

/** The DMG logo and the word "Studio". Takes its text colour from where it sits. */
export function BrandMark() {
  return (
    <>
      <svg className="logo-fader" viewBox="0 0 260 220" aria-hidden="true" focusable="false">
        <rect x="42" y="4" width="8" height="212" rx="4" fill="currentColor" />
        <rect x="126" y="4" width="8" height="212" rx="4" fill="currentColor" />
        <rect x="210" y="4" width="8" height="212" rx="4" fill="currentColor" />
        <rect x="12" y="128" width="68" height="40" rx="8" fill="currentColor" />
        <rect x="22" y="146" width="48" height="4" rx="2" className="logo-slot" />
        <rect x="96" y="36" width="68" height="40" rx="8" fill="#e0322b" />
        <rect x="106" y="54" width="48" height="4" rx="2" className="logo-slot" />
        <rect x="180" y="88" width="68" height="40" rx="8" fill="currentColor" />
        <rect x="190" y="106" width="48" height="4" rx="2" className="logo-slot" />
      </svg>
      <span className="logo-text">
        <span className="logo-mark">DMG</span>
        <span className="brand-word">Studio</span>
      </span>
    </>
  );
}

export function Wordmark() {
  return (
    <Link to="/" className="wordmark" aria-label={`${site.name}, home`}>
      <BrandMark />
    </Link>
  );
}

/** "More" in the header: a small menu with Visit and the repair service. */
function MoreMenu({ visitLabel, myBookingLabel }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const btnRef = useRef(null);
  const { pathname, hash } = useLocation();

  // Any page change closes it.
  useEffect(() => setOpen(false), [pathname, hash]);

  useEffect(() => {
    if (!open) return undefined;
    // Visible items only: "My booking" is hidden in the menu on wider screens.
    const items = () =>
      Array.from(rootRef.current?.querySelectorAll('[role="menuitem"]') || []).filter((el) => el.offsetParent !== null);
    items()[0]?.focus();
    const onDown = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const list = items();
        const i = list.indexOf(document.activeElement);
        const next = e.key === 'ArrowDown' ? (i + 1) % list.length : (i - 1 + list.length) % list.length;
        list[next]?.focus();
      }
      if (e.key === 'Tab') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="more-menu" ref={rootRef}>
      <button
        ref={btnRef}
        type="button"
        className="nav-link more-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="more-menu-list"
        onClick={() => setOpen((o) => !o)}
      >
        More
        <ChevronDown className="more-chev" aria-hidden="true" />
      </button>
      {open && (
        <div id="more-menu-list" className="more-pop" role="menu" aria-label="More">
          {/* On phones "My booking" lives here instead of in the header row. */}
          <Link to="/check" role="menuitem" className="more-item more-only-sm">
            <Ticket aria-hidden="true" />
            <span>{myBookingLabel}</span>
          </Link>
          <Link to="/#visit" role="menuitem" className="more-item">
            <MapPin aria-hidden="true" />
            <span>{visitLabel}</span>
          </Link>
          <button
            type="button"
            role="menuitem"
            className="more-item"
            aria-haspopup="dialog"
            onClick={() => {
              setOpen(false);
              openRepairPromo(btnRef.current);
            }}
          >
            <Wrench aria-hidden="true" />
            <span>
              Repair &amp; restoration
              <small>Guitars and bass</small>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

export function SiteHeader() {
  const { pathname } = useLocation();
  const onBooking = pathname.startsWith('/book');
  const { text: t } = useCopy();
  return (
    <header className="site-header">
      <div className="wrap site-header-inner">
        <Wordmark />
        <nav className="site-nav" aria-label="Main">
          <MoreMenu visitLabel={t['nav.visit']} myBookingLabel={t['nav.myBooking']} />
          <NavLink to="/check" className="nav-link nav-hide-sm">{t['nav.myBooking']}</NavLink>
          {!onBooking && (
            <Link to="/book" className="btn btn-primary btn-sm nav-cta">
              {t['nav.book']}
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const info = useStudioInfo();
  const { text: t } = useCopy();
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <Wordmark />
        </div>
        <div className="footer-col">
          <h2>{t['footer.findUs']}</h2>
          <p className="footer-line">
            <MapPin aria-hidden="true" />
            <span>
              {info.address.map((l, i) =>
                /^https?:\/\//i.test(l.trim()) ? (
                  <a key={i} className="block" href={l.trim()} target="_blank" rel="noreferrer">
                    Open in Maps
                  </a>
                ) : (
                  <span key={i} className="block">
                    {l}
                  </span>
                ),
              )}
            </span>
          </p>
        </div>
        <div className="footer-col">
          <h2>{t['footer.talkToUs']}</h2>
          <p className="footer-line">
            <Phone aria-hidden="true" />
            <a href={`tel:${info.phone.replace(/\s/g, '')}`}>{info.phone}</a>
          </p>
          {info.email && (
            <p className="footer-line">
              <Mail aria-hidden="true" />
              <a href={`mailto:${info.email}`}>{info.email}</a>
            </p>
          )}
          <p className="footer-line">
            <MessageCircle aria-hidden="true" />
            <a href={info.messenger} target="_blank" rel="noreferrer">
              {t['footer.messengerLine']}
            </a>
          </p>
        </div>
        <div className="footer-col footer-social">
          <h2>{t['footer.follow']}</h2>
          {info.socials.map((s) => (
            <p key={s.label}>
              <a href={s.href} target="_blank" rel="noreferrer">
                {s.label}
              </a>
            </p>
          ))}
        </div>
      </div>
      <div className="wrap footer-base">
        <span>
          © {new Date().getFullYear()} {site.name}
        </span>
        <span className="footer-links">
          <Link to="/check">{t['footer.myBooking']}</Link>
          <Link to="/admin">Staff login</Link>
        </span>
      </div>
    </footer>
  );
}
