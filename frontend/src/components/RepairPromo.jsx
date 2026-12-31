import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mail, MessageCircle, Phone, Wrench, X } from 'lucide-react';
import { useStudioInfo } from '../lib/site-data.jsx';
import '../styles/promo.css';

/**
 * Guitar and bass repair, as a promo card (no page of its own). It is opened from the header's
 * More menu and from the bubble on Home: both call openRepairPromo(el), and the card grows out of
 * that element and shrinks back into it on close (same FLIP move as the free-hour promo).
 * Price, timing and drop-off are agreed with each customer, so the card sends them to Messenger.
 */

const EVENT = 'dmg:repair-promo';
const SERVICES = ['Setup', 'Restringing', 'Fret work', 'Electronics', 'Restoration', 'Refinishing and repainting'];
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function openRepairPromo(origin) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { origin } }));
}

/** Its own short section on Home, after "The studio". */
export function RepairSection() {
  const info = useStudioInfo();
  return (
    <section className="section repair-band" aria-labelledby="repair-band-title">
      <div className="wrap">
      <div className="repair-band-inner">
        <div className="repair-band-text">
          <p className="repair-kicker">
            <Wrench aria-hidden="true" /> New at DMG
          </p>
          <h2 id="repair-band-title" className="repair-band-title">
            Guitar &amp; bass <span>repair</span>
          </h2>        </div>
        <div className="repair-band-actions">
          <button
            type="button"
            className="btn btn-outline"
            aria-haspopup="dialog"
            onClick={(e) => openRepairPromo(e.currentTarget)}
          >
            See what we fix
          </button>
          <a className="btn btn-primary" href={info.messenger} target="_blank" rel="noreferrer">
            <MessageCircle aria-hidden="true" /> Message us for a quote
          </a>
        </div>
      </div>
      </div>
    </section>
  );
}

/** Mounted once in the public layout. */
export function RepairPromo() {
  const info = useStudioInfo();
  const cardRef = useRef(null);
  const closeRef = useRef(null);
  const originRef = useRef(null);
  const [phase, setPhase] = useState('closed'); // closed | opening | open | closing

  useEffect(() => {
    const onOpen = (e) => {
      originRef.current = e.detail?.origin || null;
      setPhase((p) => (p === 'closed' ? 'opening' : p));
    };
    window.addEventListener(EVENT, onOpen);
    return () => window.removeEventListener(EVENT, onOpen);
  }, []);

  const close = useCallback(() => setPhase((p) => (p === 'open' ? 'closing' : p)), []);

  // Transform that puts the card on the element it came from; measured with no transform applied.
  const fromOrigin = (card) => {
    card.style.transition = 'none';
    card.style.transform = 'none';
    const r = card.getBoundingClientRect();
    const o = originRef.current?.isConnected ? originRef.current.getBoundingClientRect() : null;
    if (!o || !o.width || !r.width || !r.height) return 'translateY(24px) scale(0.94)';
    return `translate(${o.left - r.left}px, ${o.top - r.top}px) scale(${o.width / r.width}, ${o.height / r.height})`;
  };

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card || (phase !== 'opening' && phase !== 'closing')) return undefined;
    if (reduceMotion()) {
      setPhase(phase === 'opening' ? 'open' : 'closed');
      return undefined;
    }
    const start = fromOrigin(card);
    if (phase === 'opening') card.style.transform = start;
    card.getBoundingClientRect();
    card.style.transition = '';
    card.style.transform = phase === 'opening' ? 'none' : start;
    const t = setTimeout(() => setPhase((p) => (p === 'opening' ? 'open' : p === 'closing' ? 'closed' : p)), 900);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase === 'opening') closeRef.current?.focus({ preventScroll: true });
    if (phase === 'closed' && originRef.current?.isConnected) {
      originRef.current.focus({ preventScroll: true });
      originRef.current = null;
    }
  }, [phase]);

  useEffect(() => {
    if (phase === 'closed') return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') {
        const els = Array.from(cardRef.current?.querySelectorAll('a[href], button') || []);
        if (!els.length) return;
        const i = els.indexOf(document.activeElement);
        if (i === -1) {
          e.preventDefault();
          els[0].focus();
        } else if (e.shiftKey && i === 0) {
          e.preventDefault();
          els[els.length - 1].focus();
        } else if (!e.shiftKey && i === els.length - 1) {
          e.preventDefault();
          els[0].focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const app = document.getElementById('root');
    if (app) app.inert = true;
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      if (app) app.inert = false;
    };
  }, [phase, close]);

  if (phase === 'closed') return null;

  const onEnd = (e) => {
    if (e.target !== e.currentTarget || e.propertyName !== 'transform') return;
    setPhase((p) => (p === 'opening' ? 'open' : p === 'closing' ? 'closed' : p));
  };

  return createPortal(
    <div className={`promo-modal is-${phase}`} role="dialog" aria-modal="true" aria-labelledby="repair-title">
      <div className="promo-backdrop" onClick={close} />
      <div ref={cardRef} className="promo-card repair-card" onTransitionEnd={onEnd}>
        <div className="promo-card-body">
          <p className="repair-kicker">New at DMG</p>
          <h2 id="repair-title" className="promo-card-title">
            Guitar &amp; bass repair
          </h2>
          <ul className="repair-services">
            {SERVICES.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <p className="promo-card-note">
            Message us what your guitar or bass needs. We'll talk it through and give you a quote, then you drop it off at
            the studio.
          </p>
          <div className="repair-actions">
            <a className="btn btn-primary" href={info.messenger} target="_blank" rel="noreferrer">
              <MessageCircle aria-hidden="true" /> Message us for a quote
            </a>
            <a className="btn btn-outline" href={`tel:${info.phone.replace(/\s/g, '')}`}>
              <Phone aria-hidden="true" /> Call {info.phone}
            </a>
            {info.email && (
              <a
                className="btn btn-outline repair-email"
                href={`mailto:${info.email}?subject=${encodeURIComponent('Guitar / bass repair quote')}`}
              >
                <Mail aria-hidden="true" /> {info.email}
              </a>
            )}
          </div>
        </div>
        <button ref={closeRef} type="button" className="promo-close" onClick={close} aria-label="Close">
          <X aria-hidden="true" />
        </button>
      </div>
    </div>,
    document.body
  );
}
