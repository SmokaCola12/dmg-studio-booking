import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, X, ZoomIn, ZoomOut } from 'lucide-react';

/**
 * "The studio" grid. Tap a tile and it grows out of its place to the middle of the screen,
 * with the rest of the page dimmed behind it. Once it has landed, left and right arrows
 * (and the arrow keys, and a swipe) step through the photos and loop round at either end.
 *
 * items: [{ key, src?, thumb?, alt?, label? }]. thumb is the smaller file for the tile; src opens in the viewer. Without src the tile is a "Photo to come" placeholder.
 */

const DEFAULT_RATIO = 3 / 2;
const MAX_ZOOM = 4;
const TAP_ZOOM = 2.5;
const NO_ZOOM = { s: 1, x: 0, y: 0 };

function target(ratio, full = false) {
  // visualViewport is the part of the page actually on screen (it shrinks with the phone keyboard or browser bars).
  const vv = window.visualViewport;
  const vw = vv ? vv.width : window.innerWidth;
  const vh = vv ? vv.height : window.innerHeight;
  const ox = vv ? vv.offsetLeft : 0;
  const oy = vv ? vv.offsetTop : 0;
  // Full screen: the photo fills the screen edge to edge; otherwise leave room for the buttons and caption.
  const maxW = full ? vw : Math.min(vw - 24, 1100);
  const maxH = full ? vh : vh - (vw < 640 ? 190 : 170);
  let w = maxW;
  let h = w / ratio;
  if (h > maxH) {
    h = maxH;
    w = h * ratio;
  }
  return { left: ox + (vw - w) / 2, top: oy + (vh - h) / 2 - (full ? 0 : 10), width: w, height: h };
}

const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

export function Gallery({ items }) {
  const tiles = useRef([]);
  const [open, setOpen] = useState(null); // index of the photo being viewed, or null
  const [phase, setPhase] = useState('closed'); // closed | from | open | to
  const [box, setBox] = useState(null);
  const [ratios, setRatios] = useState({});
  const opener = useRef(null);
  const touchAt = useRef(0); // last touch, so the browser's emulated double-click after a double-tap is ignored
  const closeBtn = useRef(null);
  const lbRef = useRef(null);
  const returnFocus = useRef(false);
  const [full, setFull] = useState(false); // photo fills the screen
  const [zoom, setZoom] = useState(NO_ZOOM); // s = scale, x/y = pan in px from the centre
  const gesture = useRef(null); // the touch gesture in progress
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const nativeFull = useRef(false); // we asked the browser for real full screen
  const zoomed = zoom.s > 1.01;

  const count = items.length;

  const openAt = (i) => {
    const el = tiles.current[i];
    if (!el) return;
    const r = el.getBoundingClientRect();
    opener.current = el;
    setBox({ left: r.left, top: r.top, width: r.width, height: r.height });
    setOpen(i);
    setPhase('from');
  };

  // Next frame after mounting at the tile's rectangle: move to the enlarged rectangle.
  useLayoutEffect(() => {
    if (phase !== 'from') return undefined;
    const id = requestAnimationFrame(() => {
      setBox(target(ratios[open] || DEFAULT_RATIO, full));
      setPhase('open');
    });
    return () => cancelAnimationFrame(id);
  }, [phase, open, ratios, full]);

  const leaveNativeFull = () => {
    if (nativeFull.current && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    nativeFull.current = false;
  };

  const close = useCallback(() => {
    if (open === null) return;
    leaveNativeFull();
    setFull(false);
    setZoom(NO_ZOOM);
    const el = tiles.current[open];
    opener.current = el;
    if (el) {
      const r = el.getBoundingClientRect();
      setBox({ left: r.left, top: r.top, width: r.width, height: r.height });
    }
    setPhase('to');
  }, [open]);

  const finish = () => {
    if (phase === 'to') {
      returnFocus.current = true;
      setPhase('closed');
      setOpen(null);
    }
  };

  // The tile is hidden until the phase is 'closed', so give focus back after that render, not before.
  useEffect(() => {
    if (phase === 'closed' && returnFocus.current) {
      returnFocus.current = false;
      opener.current?.focus({ preventScroll: true });
    }
  }, [phase]);

  const step = useCallback(
    (d) => {
      if (open === null || count < 2) return;
      const next = (open + d + count) % count;
      setOpen(next);
      setZoom(NO_ZOOM);
      setBox(target(ratios[next] || DEFAULT_RATIO, full));
    },
    [open, count, ratios, full]
  );

  /** Keep the zoomed photo covering its frame: no empty edges while panning. */
  const clampZoom = useCallback(
    (s, x, y) => {
      const sc = Math.min(MAX_ZOOM, Math.max(1, s));
      if (sc <= 1.01) return NO_ZOOM;
      const mx = ((sc - 1) * (box?.width || 0)) / 2;
      const my = ((sc - 1) * (box?.height || 0)) / 2;
      return { s: sc, x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) };
    },
    [box]
  );

  /** Zoom to scale `s`, keeping the point (px, py) under the finger or cursor still. px/py are from the frame's centre. */
  const zoomAt = useCallback(
    (s, px = 0, py = 0) =>
      setZoom((z) => {
        const k = Math.min(MAX_ZOOM, Math.max(1, s)) / z.s;
        return clampZoom(z.s * k, px - (px - z.x) * k, py - (py - z.y) * k);
      }),
    [clampZoom]
  );

  /** A screen point as an offset from the frame's centre. */
  const fromCentre = (clientX, clientY) => ({
    x: clientX - ((box?.left || 0) + (box?.width || 0) / 2),
    y: clientY - ((box?.top || 0) + (box?.height || 0) / 2),
  });

  const toggleZoom = (clientX, clientY) => {
    if (zoomed) setZoom(NO_ZOOM);
    else {
      const p = clientX === undefined ? { x: 0, y: 0 } : fromCentre(clientX, clientY);
      zoomAt(TAP_ZOOM, p.x, p.y);
    }
  };

  const toggleFull = useCallback(() => {
    setZoom(NO_ZOOM);
    setFull((f) => {
      const next = !f;
      // Real full screen where the browser allows it (not on iPhone); the photo fills the window either way.
      if (next && lbRef.current?.requestFullscreen) {
        nativeFull.current = true;
        lbRef.current.requestFullscreen().catch(() => {
          nativeFull.current = false;
        });
      } else if (!next) leaveNativeFull();
      return next;
    });
  }, []);

  // Leaving the browser's full screen (Esc, or the system gesture) also leaves our full-screen view.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement && nativeFull.current) {
        nativeFull.current = false;
        setFull(false);
        setZoom(NO_ZOOM);
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // The frame changed size (rotation, full screen): keep the zoom inside it.
  useEffect(() => {
    setZoom((z) => clampZoom(z.s, z.x, z.y));
  }, [clampZoom]);

  const onTouchStart = (e) => {
    touchAt.current = Date.now();
    if (e.touches.length === 2) {
      const [a, b] = e.touches;
      const c = fromCentre((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
      gesture.current = { kind: 'pinch', d0: dist(a, b) || 1, s0: zoom.s, x0: zoom.x, y0: zoom.y, cx: c.x, cy: c.y };
    } else if (e.touches.length === 1) {
      const t = e.touches[0];
      gesture.current = { kind: 'one', sx: t.clientX, sy: t.clientY, zx: zoom.x, zy: zoom.y, t: Date.now(), moved: false, pinched: gesture.current?.kind === 'pinch' };
    }
  };

  const onTouchMove = (e) => {
    const g = gesture.current;
    if (!g) return;
    if (g.kind === 'pinch' && e.touches.length === 2) {
      const [a, b] = e.touches;
      const s = Math.min(MAX_ZOOM, Math.max(1, (g.s0 * dist(a, b)) / g.d0));
      const c = fromCentre((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
      // Keep the pinched spot under the fingers, and follow the fingers as they move.
      const k = s / g.s0;
      setZoom(clampZoom(s, c.x - (g.cx - g.x0) * k, c.y - (g.cy - g.y0) * k));
    } else if (g.kind === 'one' && e.touches.length === 1) {
      const t = e.touches[0];
      const dx = t.clientX - g.sx;
      const dy = t.clientY - g.sy;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) g.moved = true;
      if (zoomed) setZoom(clampZoom(zoom.s, g.zx + dx, g.zy + dy));
    }
  };

  const onTouchEnd = (e) => {
    const g = gesture.current;
    if (!g) return;
    if (e.touches.length === 1) {
      // Lifted one finger of a pinch: carry on as a one-finger pan from here.
      const t = e.touches[0];
      gesture.current = { kind: 'one', sx: t.clientX, sy: t.clientY, zx: zoom.x, zy: zoom.y, t: Date.now(), moved: true, pinched: true };
      return;
    }
    if (e.touches.length > 0) return;
    gesture.current = null;
    if (g.kind !== 'one' || g.pinched) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - g.sx;
    if (!g.moved && Date.now() - g.t < 300) {
      // A tap: two quick taps in the same spot toggle the zoom there.
      const last = lastTap.current;
      if (Date.now() - last.t < 320 && Math.hypot(t.clientX - last.x, t.clientY - last.y) < 30) {
        lastTap.current = { t: 0, x: 0, y: 0 };
        toggleZoom(t.clientX, t.clientY);
      } else lastTap.current = { t: Date.now(), x: t.clientX, y: t.clientY };
      return;
    }
    // A sideways swipe moves to the next photo, but only when not zoomed in (then it pans).
    if (!zoomed && Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
  };

  // Mouse: drag to pan while zoomed.
  const onPointerDown = (e) => {
    if (e.pointerType !== 'mouse' || !zoomed) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { kind: 'drag', sx: e.clientX, sy: e.clientY, zx: zoom.x, zy: zoom.y };
  };
  const onPointerMove = (e) => {
    const g = gesture.current;
    if (g?.kind !== 'drag') return;
    setZoom(clampZoom(zoom.s, g.zx + e.clientX - g.sx, g.zy + e.clientY - g.sy));
  };
  const onPointerUp = () => {
    if (gesture.current?.kind === 'drag') gesture.current = null;
  };

  // Keep the enlarged photo fitted when the window changes, or once the real picture size is known.
  useEffect(() => {
    if (phase !== 'open') return undefined;
    const fit = () => setBox(target(ratios[open] || DEFAULT_RATIO, full));
    fit();
    window.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('resize', fit);
      window.visualViewport?.removeEventListener('resize', fit);
    };
  }, [phase, open, ratios, full]);

  useEffect(() => {
    if (open === null) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'f' || e.key === 'F') toggleFull();
      else if (e.key === '+' || e.key === '=') zoomAt(zoom.s * 1.5);
      else if (e.key === '-') zoomAt(zoom.s / 1.5);
      else if (e.key === '0') setZoom(NO_ZOOM);
      else if (e.key === 'Tab') {
        // Keep Tab inside the lightbox: cycle through its buttons.
        const btns = Array.from(lbRef.current?.querySelectorAll('button') || []).filter((b) => !b.disabled);
        if (!btns.length) return;
        const i = btns.indexOf(document.activeElement);
        if (i === -1) {
          e.preventDefault();
          btns[e.shiftKey ? btns.length - 1 : 0].focus({ preventScroll: true });
        } else if (e.shiftKey && i === 0) {
          e.preventDefault();
          btns[btns.length - 1].focus({ preventScroll: true });
        } else if (!e.shiftKey && i === btns.length - 1) {
          e.preventDefault();
          btns[0].focus({ preventScroll: true });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close, step, toggleFull, zoomAt, zoom.s]);

  useEffect(() => {
    if (phase === 'open') closeBtn.current?.focus({ preventScroll: true });
  }, [phase]);

  const current = open === null ? null : items[open];
  const landed = phase === 'open';

  return (
    <>
      <div className="gallery">
        {items.map((g, i) => (
          <figure key={g.key} className={`gallery-item${g.src ? '' : ' gallery-placeholder'}`}>
            <button
              type="button"
              className="gallery-open"
              ref={(el) => {
                tiles.current[i] = el;
              }}
              onClick={() => openAt(i)}
              aria-label={`Enlarge photo: ${g.alt || g.label}`}
              style={{ visibility: open === i && phase !== 'closed' ? 'hidden' : undefined }}
            >
              {g.src ? (
                <img src={g.thumb || g.src} alt="" loading="lazy" decoding="async" width="600" height="400" />
              ) : (
                <>
                  <span className="label">Photo to come</span>
                  <span className="gallery-cap">{g.label}</span>
                </>
              )}
            </button>
          </figure>
        ))}
      </div>

      {/* On <body>: the section around the gallery animates in with a transform, which would
          pin this fixed viewer to the section instead of the screen. */}
      {current &&
        createPortal(
        <div
          ref={lbRef}
          className={`lb${landed ? ' is-open' : ''}${phase === 'to' ? ' is-closing' : ''}${full ? ' is-full' : ''}${zoomed ? ' is-zoomed' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label="Studio photos"
          onTouchStart={landed ? onTouchStart : undefined}
          onTouchMove={landed ? onTouchMove : undefined}
          onTouchEnd={landed ? onTouchEnd : undefined}
        >
          <div className="lb-backdrop" onClick={close} />
          <div
            className="lb-card"
            style={box}
            onTransitionEnd={(e) => {
              if (e.target === e.currentTarget && e.propertyName === 'width') finish();
            }}
            onDoubleClick={(e) => landed && Date.now() - touchAt.current > 800 && toggleZoom(e.clientX, e.clientY)}
            onWheel={(e) => {
              if (!landed) return;
              const p = fromCentre(e.clientX, e.clientY);
              zoomAt(zoom.s * Math.exp(-e.deltaY * 0.0025), p.x, p.y);
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {current.src ? (
              <img
                key={current.key}
                src={current.src}
                alt={current.alt || ''}
                draggable="false"
                style={zoomed ? { transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.s})` } : undefined}
                onLoad={(e) => {
                  const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                  if (w && h) setRatios((r) => (r[open] ? r : { ...r, [open]: w / h }));
                }}
              />
            ) : (
              <div className="lb-placeholder">
                <span className="label">Photo to come</span>
                <strong>{current.label}</strong>
              </div>
            )}
          </div>

          <div className="lb-ui" inert={!landed}>
            <button ref={closeBtn} type="button" className="lb-btn lb-close" onClick={close} aria-label="Close">
              <X aria-hidden="true" />
            </button>
            {current.src && (
              <div className="lb-tools">
                <button
                  type="button"
                  className="lb-btn"
                  onClick={() => toggleZoom()}
                  aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
                  aria-pressed={zoomed}
                >
                  {zoomed ? <ZoomOut aria-hidden="true" /> : <ZoomIn aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  className="lb-btn"
                  onClick={toggleFull}
                  aria-label={full ? 'Exit full screen' : 'Full screen'}
                  aria-pressed={full}
                >
                  {full ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
                </button>
              </div>
            )}
            {count > 1 && (
              <>
                <button type="button" className="lb-btn lb-prev" onClick={() => step(-1)} aria-label="Previous photo">
                  <ChevronLeft aria-hidden="true" />
                </button>
                <button type="button" className="lb-btn lb-next" onClick={() => step(1)} aria-label="Next photo">
                  <ChevronRight aria-hidden="true" />
                </button>
              </>
            )}
            <p className="lb-caption" aria-live="polite">
              {current.alt || current.label ? <span>{current.alt || current.label}</span> : null}
              {count > 1 && (
                <span className="lb-count">
                  {open + 1} / {count}
                </span>
              )}
            </p>
          </div>
        </div>,
          document.body
        )}
    </>
  );
}
