import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Gift, X } from 'lucide-react';
import '../styles/promo.css';

/**
 * The promo as a chip that opens into a pop-up. It never opens by itself: tapping the chip grows the
 * card out of it, and on close the card shrinks back into the chip.
 * The move is a FLIP: the card is laid out at its final spot, then transformed from the chip's box.
 */

const TAPPED_KEY = 'dmg.promoTapped';
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function HourBlocks({ buy, free, className }) {
  return (
    <span className={className} aria-hidden="true">
      {Array.from({ length: buy }, (_, i) => (
        <i key={i} />
      ))}
      {Array.from({ length: free }, (_, i) => (
        <i key={`f${i}`} className="is-free" />
      ))}
    </span>
  );
}

export function PromoPopup({ text, note, buy, free }) {
  const chipRef = useRef(null);
  const cardRef = useRef(null);
  const closeRef = useRef(null);
  const byUser = useRef(false);
  const [phase, setPhase] = useState('closed'); // closed | opening | open | closing
  const [landed, setLanded] = useState(false); // chip "catches" the card after a close
  // Until the customer taps the chip it bobs and shows a glowing dot; after that it stays still for the visit.
  const [tapped, setTapped] = useState(() => {
    try {
      return sessionStorage.getItem(TAPPED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const markTapped = () => {
    setTapped(true);
    try {
      sessionStorage.setItem(TAPPED_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  const open = useCallback(() => {
    setLanded(false);
    setPhase('opening');
  }, []);
  const close = useCallback(() => {
    byUser.current = true;
    // Not mid-opening: that would snap the half-grown card to full size before it shrinks.
    setPhase((p) => (p === 'open' ? 'closing' : p));
  }, []);


  // Card transform from the chip's box: measured with no transform, so it is always exact.
  const fromChip = (card) => {
    card.style.transition = 'none';
    card.style.transform = 'none';
    const r = card.getBoundingClientRect();
    const c = chipRef.current?.getBoundingClientRect();
    if (!c || !r.width || !r.height) return 'scale(0.9)';
    return `translate(${c.left - r.left}px, ${c.top - r.top}px) scale(${c.width / r.width}, ${c.height / r.height})`;
  };

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return undefined;
    if (phase !== 'opening' && phase !== 'closing') return undefined;
    if (reduceMotion()) {
      setPhase(phase === 'opening' ? 'open' : 'closed');
      return undefined;
    }
    const start = fromChip(card);
    if (phase === 'opening') card.style.transform = start;
    card.getBoundingClientRect(); // commit the start frame
    card.style.transition = '';
    card.style.transform = phase === 'opening' ? 'none' : start;
    // In case transitionend never fires (tab hidden, interrupted).
    const t = setTimeout(() => setPhase((p) => (p === 'opening' ? 'open' : p === 'closing' ? 'closed' : p)), 900);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    // Focus moves in as soon as it starts opening, so a Tab during the animation can't reach the page behind.
    if (phase === 'opening' || phase === 'open') closeRef.current?.focus({ preventScroll: true });
    if (phase === 'closed' && byUser.current) {
      byUser.current = false;
      setLanded(true);
      chipRef.current?.focus({ preventScroll: true });
    }
  }, [phase]);

  useEffect(() => {
    if (phase === 'closed') return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') {
        // Only two controls inside: keep Tab between them.
        const btns = Array.from(cardRef.current?.querySelectorAll('button') || []);
        if (!btns.length) return;
        const i = btns.indexOf(document.activeElement);
        if (i === -1) {
          // Focus is somewhere else (e.g. after a tap on the card text): bring it back inside.
          e.preventDefault();
          btns[0].focus();
        } else if (e.shiftKey && i === 0) {
          e.preventDefault();
          btns[btns.length - 1].focus();
        } else if (!e.shiftKey && i === btns.length - 1) {
          e.preventDefault();
          btns[0].focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // The pop-up lives on <body>; the app behind it is inert while it is up.
    const app = document.getElementById('root');
    if (app) app.inert = true;
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      if (app) app.inert = false;
    };
  }, [phase, close]);

  const onEnd = (e) => {
    if (e.target !== e.currentTarget || e.propertyName !== 'transform') return;
    setPhase((p) => (p === 'opening' ? 'open' : p === 'closing' ? 'closed' : p));
  };

  return (
    <>
      <button
        ref={chipRef}
        type="button"
        className={`promo-chip${landed ? ' is-landed' : ''}${tapped ? '' : ' is-calling'}`}
        style={{ visibility: phase === 'closed' ? undefined : 'hidden' }}
        onClick={() => {
          markTapped();
          open();
        }}
        aria-haspopup="dialog"
        aria-expanded={phase !== 'closed'}
        onAnimationEnd={() => setLanded(false)}
      >
        <Gift className="promo-chip-icon" aria-hidden="true" />
        <span className="promo-chip-text">{text}</span>
        <HourBlocks buy={buy} free={free} className="promo-blocks promo-blocks--chip" />
        {!tapped && <span className="promo-chip-dot" aria-hidden="true" />}
      </button>

      {/* Rendered on <body>: #main is its own stacking layer (page transitions), so inside it the header would win. */}
      {phase !== 'closed' &&
        createPortal(
        <div className={`promo-modal is-${phase}`} role="dialog" aria-modal="true" aria-labelledby="promo-title">
          <div className="promo-backdrop" onClick={close} />
          <div ref={cardRef} className="promo-card" onTransitionEnd={onEnd}>
            <div className="promo-card-body">
              <HourBlocks buy={buy} free={free} className="promo-blocks" />
              <h2 id="promo-title" className="promo-card-title">
                {text}
              </h2>
              {note && <p className="promo-card-note">{note}</p>}
              <button type="button" className="btn btn-primary promo-card-ok" onClick={close}>
                Got it
              </button>
            </div>
            <button ref={closeRef} type="button" className="promo-close" onClick={close} aria-label="Close">
              <X aria-hidden="true" />
            </button>
          </div>
        </div>,
          document.body
        )}
    </>
  );
}
