import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { SiteProvider } from './lib/site-data.jsx';
import { SiteFooter, SiteHeader } from './components/SiteChrome.jsx';
import { RepairPromo } from './components/RepairPromo.jsx';
import Splash from './components/Splash.jsx';
import Home from './pages/Home.jsx';
import Book from './pages/Book.jsx';
import BookingDone from './pages/BookingDone.jsx';
import CheckBooking from './pages/CheckBooking.jsx';

// The admin is a separate chunk so the public site stays light on phones.
const AdminApp = lazy(() => import('./pages/admin/AdminApp.jsx'));
// The payment page is only needed after booking, so it loads on demand too.
const PayBooking = lazy(() => import('./pages/PayBooking.jsx'));

/**
 * The location the routes render. A change of page runs inside a View Transition (a quick cross-fade with a
 * slight rise, styled in motion.css) where the browser has the API and motion is allowed; otherwise, and for
 * search or hash changes on the same page, it follows the real location straight away.
 */
function useTransitionLocation() {
  const location = useLocation();
  const [shown, setShown] = useState(location);
  const current = useRef(null);

  useEffect(() => {
    if (location.pathname === shown.pathname) {
      if (location !== shown) setShown(location);
      return;
    }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof document.startViewTransition !== 'function') {
      setShown(location);
      return;
    }
    const root = document.documentElement;
    root.dataset.vt = '';
    let vt;
    try {
      vt = document.startViewTransition(() => {
        flushSync(() => setShown(location));
      });
    } catch {
      delete root.dataset.vt;
      setShown(location);
      return;
    }
    current.current = vt;
    vt.finished.finally(() => {
      if (current.current === vt) delete root.dataset.vt;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location]);

  // Same page (search or hash change): render the real location now, not a frame later.
  return location.pathname === shown.pathname ? location : shown;
}

function ScrollToTop({ location }) {
  const { pathname, hash, key } = location;
  // Without this, a reload restores the old scroll position before the page content has loaded.
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  }, []);
  // Layout effect on the shown location: the scroll lands with the new page, inside the page transition.
  useLayoutEffect(() => {
    if (hash) {
      // The section may not be mounted yet when arriving from another page: try for about a second.
      let tries = 0;
      let raf = 0;
      const find = () => {
        let el = null;
        try {
          el = document.getElementById(decodeURIComponent(hash.slice(1)));
        } catch {
          el = document.getElementById(hash.slice(1));
        }
        if (el) {
          el.scrollIntoView();
        } else if (tries++ < 60) {
          raf = requestAnimationFrame(find);
        } else {
          window.scrollTo(0, 0);
        }
      };
      find();
      return () => cancelAnimationFrame(raf);
    }
    window.scrollTo(0, 0);
    return undefined;
  }, [pathname, hash, key]);
  return null;
}

function PublicLayout() {
  return (
    <SiteProvider>
      <SiteHeader />
      <main id="main">
        <Outlet />
      </main>
      <SiteFooter />
      <RepairPromo />
    </SiteProvider>
  );
}

function NotFound() {
  return (
    <div className="page wrap">
      <h1 className="page-title">This page doesn’t exist</h1>
      <p className="page-lead">The link might be old or mistyped.</p>
      <p style={{ marginTop: 24 }}>
        <Link to="/" className="btn btn-dark">
          Go to the home page
        </Link>
      </p>
    </div>
  );
}

export default function App() {
  const location = useTransitionLocation();
  return (
    <>
      <ScrollToTop location={location} />
      <Splash />
      <Routes location={location}>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="book" element={<Book />} />
          <Route path="booking/:code" element={<BookingDone />} />
          <Route
            path="booking/:code/pay"
            element={
              <Suspense fallback={<div className="page wrap" aria-busy="true" />}>
                <PayBooking />
              </Suspense>
            }
          />
          <Route path="check" element={<CheckBooking />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route
          path="admin/*"
          element={
            <Suspense fallback={<div className="admin-loading" />}>
              <AdminApp />
            </Suspense>
          }
        />
      </Routes>
      <Toaster theme="system" position="top-center" mobileOffset={{ top: 'calc(env(safe-area-inset-top, 0px) + 12px)' }} closeButton={false} />
    </>
  );
}
