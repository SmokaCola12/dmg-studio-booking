import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import clsx from 'clsx';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { adminApi } from '../../lib/api.js';
import { site, SHOW_HOW_TO_GUIDE } from '../../config/site.js';
import { COPY_FIELDS, COPY_GROUPS, FAQ_LIMITS, RULE_LIMITS } from '../../config/copy.js';
import { ConfirmDialog, Field, Switch } from '../../components/ui.jsx';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The server rejects control characters in rules and site text, so Enter or a pasted line break becomes a space. */
const oneLine = (s) => String(s ?? '').replace(/[\r\n\t]+/g, ' ');

function Count({ value, max }) {
  const n = value.length;
  return (
    <span className={clsx('cp-count tnum', n >= max && 'is-full')} aria-hidden="true">
      {n}/{max}
    </span>
  );
}

/** First server message for a field, trying the shapes a validator might use. */
const pick = (fields, ...keys) => keys.map((k) => fields?.[k]).find(Boolean);

/** Shared save/reset plumbing: busy flag, inline error, field errors, confirm dialog for reset. */
function useSection(onSaved) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({});
  const [confirmReset, setConfirmReset] = useState(false);

  const run = async (payload, okMessage) => {
    setBusy(true);
    setError('');
    setFields({});
    try {
      const r = await adminApi.saveCopy(payload);
      onSaved(r?.copy || {});
      toast.success(okMessage);
      return true;
    } catch (e) {
      setError(e.message);
      setFields(e.fields || {});
      toast.error(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, fields, confirmReset, setConfirmReset, run };
}

function ResetDialog({ s, what, onConfirm }) {
  return (
    <ConfirmDialog
      open={s.confirmReset}
      onOpenChange={(o) => !o && !s.busy && s.setConfirmReset(false)}
      title={`Reset ${what} to the original?`}
      description="Your edits are removed and the website shows the original text again."
      confirmLabel={s.busy ? 'Resetting…' : 'Reset to default'}
      onConfirm={async () => {
        if (await onConfirm()) s.setConfirmReset(false);
      }}
      busy={s.busy}
      danger
    />
  );
}

function SectionActions({ s, dirty, saveLabel, hasSaved, onSave }) {
  return (
    <>
      {s.error && (
        <div className="notice notice-bad" role="alert" style={{ marginTop: 16 }}>
          {s.error}
        </div>
      )}
      <div className={clsx('save-bar cp-bar', dirty && 'is-dirty')}>
        <span className="save-bar-text">{dirty ? 'You have unsaved changes.' : hasSaved ? 'Showing your edits.' : 'Showing the original text.'}</span>
        <button type="button" className="btn btn-ghost" disabled={!hasSaved || s.busy} onClick={() => s.setConfirmReset(true)}>
          <RotateCcw /> Reset to default
        </button>
        <button type="button" className="btn btn-dark" disabled={!dirty || s.busy} onClick={onSave}>
          {s.busy ? 'Saving…' : saveLabel}
        </button>
      </div>
    </>
  );
}

/** "Show FAQ on the website": saves on its own, right away. Independent of the question list's unsaved changes. */
function FaqVisibility() {
  const [shown, setShown] = useState(null); // null until the saved value has loaded
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setLoadError('');
    adminApi
      .settings()
      .then((r) => live && setShown(r.settings?.show_faq !== false))
      .catch((e) => live && setLoadError(e.message));
    return () => {
      live = false;
    };
  }, [attempt]);

  const toggle = async (next) => {
    const prev = shown;
    setShown(next); // optimistic
    setBusy(true);
    try {
      const r = await adminApi.saveSettings({ show_faq: next });
      if (typeof r?.settings?.show_faq === 'boolean') setShown(r.settings.show_faq);
      toast.success(next ? 'FAQ is showing on the website' : 'FAQ is hidden from the website');
    } catch (e) {
      setShown(prev);
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cp-visibility">
      <label className="switch-row">
        <Switch checked={shown === true} onChange={toggle} label="Show FAQ on the website" disabled={shown === null || busy} />
        <span>
          <strong>Show FAQ on the website</strong>
          <span className="a-hint cp-visibility-hint">
            {loadError
              ? `Couldn’t load this setting: ${loadError}`
              : 'Your questions are kept when it’s hidden. Saves right away.'}
          </span>
        </span>
      </label>
      {loadError && (
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      )}
    </div>
  );
}

/** FAQ items or house rules: a list you can add to, delete from and reorder. */
function ListEditor({ kind, saved, onSaved }) {
  const isFaq = kind === 'faqs';
  const defaults = useMemo(() => (isFaq ? site.faqs.map((f) => ({ ...f })) : [...site.houseRules]), [isFaq]);
  const baseline = saved && saved.length ? saved : defaults;
  const [items, setItems] = useState(baseline);
  const [localErrs, setLocalErrs] = useState({});
  const s = useSection((copy) => onSaved(copy));
  const max = isFaq ? FAQ_LIMITS.items : RULE_LIMITS.items;

  // Reset only when this section's saved value really changed (saving another section hands us a new copy object).
  const baselineKey = JSON.stringify(baseline);
  useEffect(() => {
    setItems(baseline);
    setLocalErrs({});
  }, [baselineKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = !same(items, baseline);
  const hasSaved = !!(saved && saved.length);
  const title = isFaq ? 'FAQ' : 'House rules';

  const setAt = (i, patch) => {
    setLocalErrs({});
    setItems((list) => list.map((it, j) => (j === i ? (isFaq ? { ...it, ...patch } : patch) : it)));
  };
  const move = (i, dir) =>
    setItems((list) => {
      const j = i + dir;
      if (j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const save = () => {
    if (isFaq) {
      const errs = {};
      items.forEach((f, i) => {
        const q = f.q.trim();
        const a = f.a.trim();
        if (q && !a) errs[`${i}.a`] = 'Write an answer, or delete this question.';
        if (a && !q) errs[`${i}.q`] = 'Write the question, or delete this one.';
      });
      if (Object.keys(errs).length) {
        setLocalErrs(errs);
        toast.error('Each question needs both a question and an answer.');
        return;
      }
    }
    setLocalErrs({});
    const clean = isFaq
      ? items.map((f) => ({ q: f.q.trim(), a: f.a.trim() })).filter((f) => f.q || f.a)
      : items.map((r) => oneLine(r).trim()).filter(Boolean);
    // An emptied list means "back to the original".
    s.run({ [kind]: clean.length ? clean : null }, `${title} saved`);
  };

  const err = (i, part) =>
    isFaq
      ? localErrs[`${i}.${part}`] || pick(s.fields, `faqs.${i}.${part}`, `faqs[${i}].${part}`)
      : pick(s.fields, `rules.${i}`, `rules[${i}]`);

  return (
    <section className="set-section" aria-labelledby={`cp-${kind}`}>
      <div className="set-head">
        <h2 id={`cp-${kind}`} className="a-h2">
          {title} <span className="muted tnum">{items.length}/{max}</span>
        </h2>
        <button
          type="button"
          className="btn btn-dark btn-sm"
          disabled={s.busy || items.length >= max}
          onClick={() => setItems((l) => [...l, isFaq ? { q: '', a: '' } : ''])}
        >
          <Plus /> {isFaq ? 'Add a question' : 'Add a rule'}
        </button>
      </div>
      {isFaq && <FaqVisibility />}
      <p className="a-hint">
        {isFaq
          ? 'Shows under “Questions” on the home page, in this order. Plain text only.'
          : 'Shows under “House rules” on the home page, in this order. Plain text only.'}
      </p>
      {!isFaq && (
        <p className="a-hint cp-fixed">
          The cancellation rule is added automatically at the end of the list. It follows the cancellation cutoff in Settings, so you don’t write it here.
        </p>
      )}
      {s.fields[kind] && (
        <div className="notice notice-bad" role="alert">
          {s.fields[kind]}
        </div>
      )}

      {items.length === 0 ? (
        <div className="a-empty">Nothing here. Saving an empty list brings back the original text.</div>
      ) : (
        <ul className="cp-list">
          {items.map((it, i) => (
            <li key={i} className="cp-item">
              <div className="cp-item-body">
                {isFaq ? (
                  <>
                    <Field label={<>Question {i + 1} <Count value={it.q} max={FAQ_LIMITS.q} /></>} error={err(i, 'q')}>
                      {(p) => <input {...p} className="input" maxLength={FAQ_LIMITS.q} value={it.q} onChange={(e) => setAt(i, { q: e.target.value })} />}
                    </Field>
                    <Field label={<>Answer <Count value={it.a} max={FAQ_LIMITS.a} /></>} error={err(i, 'a')}>
                      {(p) => <textarea {...p} className="textarea" rows={4} maxLength={FAQ_LIMITS.a} value={it.a} onChange={(e) => setAt(i, { a: e.target.value })} />}
                    </Field>
                  </>
                ) : (
                  <Field label={<>Rule {i + 1} <Count value={it} max={RULE_LIMITS.each} /></>} error={err(i)}>
                    {(p) => <textarea {...p} className="textarea" rows={3} maxLength={RULE_LIMITS.each} value={it} onChange={(e) => setAt(i, oneLine(e.target.value))} enterKeyHint="done" />}
                  </Field>
                )}
              </div>
              <div className="cp-item-actions">
                <button type="button" className="btn btn-outline ct-icon-btn" aria-label={`Move ${isFaq ? 'question' : 'rule'} ${i + 1} up`} disabled={s.busy || i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp />
                </button>
                <button type="button" className="btn btn-outline ct-icon-btn" aria-label={`Move ${isFaq ? 'question' : 'rule'} ${i + 1} down`} disabled={s.busy || i === items.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown />
                </button>
                <button type="button" className="btn btn-outline ct-icon-btn cp-del" aria-label={`Delete ${isFaq ? 'question' : 'rule'} ${i + 1}`} disabled={s.busy} onClick={() => setItems((l) => l.filter((_, j) => j !== i))}>
                  <Trash2 />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <SectionActions s={s} dirty={dirty} hasSaved={hasSaved} saveLabel={`Save ${title.toLowerCase()}`} onSave={save} />
      <ResetDialog
        s={s}
        what={title.toLowerCase()}
        onConfirm={() => s.run({ [kind]: null }, `${title} reset to the original`)}
      />
    </section>
  );
}

export const FaqEditor = (props) => <ListEditor kind="faqs" {...props} />;
export const RulesEditor = (props) => <ListEditor kind="rules" {...props} />;

/** Every other site text, in collapsible groups. Blank means "use the original", shown as the placeholder. */
export function TextEditor({ saved, onSaved }) {
  const base = saved || {};
  const [values, setValues] = useState(() => ({ ...base }));
  const s = useSection((copy) => onSaved(copy));

  // Reset only when this section's saved value really changed (saving another section hands us a new copy object).
  const baseKey = JSON.stringify(base);
  useEffect(() => setValues({ ...base }), [baseKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const registered = new Set(COPY_FIELDS.map((f) => f.key));
  const staleKeys = Object.keys(base).filter((k) => !registered.has(k)); // keys removed from the registry
  const changed = COPY_FIELDS.filter((f) => oneLine(values[f.key]).trim() !== (base[f.key] || ''));
  const dirty = changed.length > 0;
  const hasSaved = Object.keys(base).some((k) => registered.has(k));
  const textError = s.fields.text;
  const err = (key) => pick(s.fields, key, `text.${key}`, `text[${key}]`);
  const hasErr = (key) => !!err(key) || (typeof textError === 'string' && textError.includes(key));

  const save = () => {
    const text = Object.fromEntries(changed.map((f) => [f.key, oneLine(values[f.key]).trim()]));
    // Also clear leftovers of removed keys so they stop counting toward the key cap.
    for (const k of staleKeys) text[k] = '';
    s.run({ text }, 'Site text saved');
  };

  return (
    <section className="set-section" aria-labelledby="cp-text">
      <div className="set-head">
        <h2 id="cp-text" className="a-h2">
          Site text
        </h2>
      </div>
      <p className="a-hint">
        Headings, buttons and short lines across the website. Leave a field blank to keep the original, which is shown in grey. Plain text only.
      </p>

      {typeof textError === 'string' && textError && (
        <div className="notice notice-bad" role="alert">
          {textError}
        </div>
      )}

      <div className="cp-groups">
        {COPY_GROUPS.filter((g) => SHOW_HOW_TO_GUIDE || g.id !== 'tour').map((g) => {
          const fields = COPY_FIELDS.filter((f) => f.group === g.id);
          const edited = fields.filter((f) => (values[f.key] || '').trim()).length;
          const subs = [...new Set(fields.map((f) => f.sub || ''))];
          return (
            <details key={g.id} className="cp-group" open={fields.some((f) => hasErr(f.key)) || undefined}>
              <summary>
                {g.title}
                {edited > 0 && <span className="cp-edited tnum">{edited} edited</span>}
              </summary>
              {subs.map((sub) => (
                <div key={sub} className="cp-sub">
                  {sub && <h3 className="cp-sub-title">{sub}</h3>}
                  <div className="form-grid">
                    {fields
                      .filter((f) => (f.sub || '') === sub)
                      .map((f) => {
                        const v = values[f.key] || '';
                        const long = f.maxLength > 60;
                        const set = (e) => setValues((x) => ({ ...x, [f.key]: oneLine(e.target.value) }));
                        return (
                          <Field
                            key={f.key}
                            className={long ? 'span-2' : undefined}
                            label={<>{f.label} <Count value={v} max={f.maxLength} /></>}
                            error={err(f.key)}
                          >
                            {(p) =>
                              long ? (
                                <textarea {...p} className="textarea" rows={f.maxLength > 160 ? 3 : 2} maxLength={f.maxLength} value={v} onChange={set} placeholder={f.default} />
                              ) : (
                                <input {...p} className="input" maxLength={f.maxLength} value={v} onChange={set} placeholder={f.default} />
                              )
                            }
                          </Field>
                        );
                      })}
                  </div>
                </div>
              ))}
            </details>
          );
        })}
      </div>

      <SectionActions s={s} dirty={dirty} hasSaved={hasSaved} saveLabel="Save site text" onSave={save} />
      <ResetDialog s={s} what="all site text" onConfirm={() => s.run({ text: {} }, 'Site text reset to the original')} />
    </section>
  );
}
