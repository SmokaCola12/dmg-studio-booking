import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import { site } from '../config/site.js';
import { COPY_DEFAULTS, DEFAULT_FAQS, DEFAULT_RULES } from '../config/copy.js';

const SiteContext = createContext(null);

/** Loads rooms, booking rules and the studio clock once for the public pages. */
export function SiteProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });

  const load = useCallback(() => {
    setState((s) => ({ ...s, status: s.data ? 'refreshing' : 'loading' }));
    api
      .site()
      .then((data) => setState({ status: 'ready', data, error: null }))
      .catch((error) => setState((s) => ({ status: s.data ? 'ready' : 'error', data: s.data, error })));
  }, []);

  useEffect(load, [load]);

  // An open tab picks up the owner's saved changes when it comes back to the front (at most every 30 seconds).
  // Silent: the status never changes and a failed request keeps the data we already have.
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 30_000) return;
      last = Date.now();
      api
        .site()
        .then((data) => setState({ status: 'ready', data, error: null }))
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);

  return <SiteContext.Provider value={{ ...state, reload: load }}>{children}</SiteContext.Provider>;
}

export const useSite = () => useContext(SiteContext);

// mapsQuery is not listed: the map pin comes from config/site.js (an old saved value pointed at the street, not the door).
const CONTACT_KEYS = ['address', 'landmark', 'phone', 'email', 'messenger', 'socials'];

/** Merges owner-edited contact details over the defaults in config/site.js, field by field. */
export function mergeContact(contact) {
  const out = { ...site };
  for (const k of CONTACT_KEYS) {
    const v = contact?.[k];
    if (v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

/** The static site config with the owner's saved contact details applied. Never blocks render. */
export function useStudioInfo() {
  const ctx = useContext(SiteContext);
  const contact = ctx?.data?.content?.contact;
  return useMemo(() => mergeContact(contact), [contact]);
}

/** Owner-saved copy exactly as the server sent it ({} when nothing is saved). */
export function useSavedCopy() {
  const ctx = useContext(SiteContext);
  return ctx?.data?.content?.copy || EMPTY_COPY;
}

const EMPTY_COPY = {};
const filled = (v) => typeof v === 'string' && v.trim() !== '';

/** Defaults merged with saved values. Blank or missing always means the built-in text. */
export function mergeCopy(saved) {
  const s = saved || {};
  const faqs = Array.isArray(s.faqs) ? s.faqs.filter((f) => f && filled(f.q) && filled(f.a)) : [];
  const rules = Array.isArray(s.rules) ? s.rules.filter(filled) : [];
  const text = { ...COPY_DEFAULTS };
  for (const [k, v] of Object.entries(s.text || {})) {
    if (k in COPY_DEFAULTS && filled(v)) text[k] = v;
  }
  return {
    faqs: faqs.length ? faqs : DEFAULT_FAQS,
    rules: rules.length ? rules : DEFAULT_RULES,
    text,
  };
}

/** { faqs, rules, text } for the public pages. Use `text['home.heroTitle']`. Never blocks render. */
export function useCopy() {
  const saved = useSavedCopy();
  return useMemo(() => mergeCopy(saved), [saved]);
}

/** Gallery photos uploaded in the admin, or an empty list. */
export function useGallery() {
  const ctx = useContext(SiteContext);
  return ctx?.data?.content?.gallery || [];
}
