import { Link, NavLink, useLocation } from 'react-router-dom';
import { MapPin, Phone, Mail, MessageCircle } from 'lucide-react';
import { site } from '../config/site.js';
import { useStudioInfo } from '../lib/site-data.jsx';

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

export function SiteHeader() {
  const { pathname } = useLocation();
  const onBooking = pathname.startsWith('/book');
  return (
    <header className="site-header">
      <div className="wrap site-header-inner">
        <Wordmark />
        <nav className="site-nav" aria-label="Main">
          <Link to="/#visit" className="nav-link nav-hide-sm">Visit</Link>
          <NavLink to="/check" className="nav-link">My booking</NavLink>
          {!onBooking && (
            <Link to="/book" className="btn btn-primary btn-sm nav-cta">
              Book
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const info = useStudioInfo();
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <Wordmark />
          <p>{site.tagline}</p>
        </div>
        <div className="footer-col">
          <h2>Find us</h2>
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
          <h2>Talk to us</h2>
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
              Message us on Messenger
            </a>
          </p>
        </div>
        <div className="footer-col footer-social">
          <h2>Follow</h2>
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
          <Link to="/check">My booking</Link>
          <Link to="/admin">Staff login</Link>
        </span>
      </div>
    </footer>
  );
}
