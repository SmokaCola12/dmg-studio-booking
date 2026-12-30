import { useState } from 'react';
import { ScrollText } from 'lucide-react';
import { POLICY_AGREE_LABEL, policySections } from '../config/policy.js';
import { Sheet } from './Sheet.jsx';

/**
 * Shown over the payment page before the GCash QR is requested. It cannot be dismissed by tapping outside, pressing
 * Escape or dragging it down: the customer either agrees (and the QR appears) or leaves ("Not now") to the booking
 * status page.
 */
export function PolicyDialog({ open, cutoffHours, holdMinutesLeft = 0, onAgree, onBack, busy = false }) {
  const [checked, setChecked] = useState(false);
  const sections = policySections(cutoffHours);

  return (
    <Sheet
      open={open}
      onOpenChange={() => {}}
      dismissible={false}
      alert
      className="policy-popup"
      titleClassName="policy-title"
      footerClassName="policy-actions"
      title={
        <>
          <ScrollText aria-hidden="true" /> Before you pay: please read our policies
        </>
      }
      description={
        <>
          Your GCash QR appears right after you agree. Cancelling or moving a booking has a deadline.
          {holdMinutesLeft > 0 ? ` Your slot is held for about ${holdMinutesLeft} more ${holdMinutesLeft === 1 ? 'minute' : 'minutes'}.` : ''}
        </>
      }
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onBack} disabled={busy}>
            Not now
          </button>
          <button type="button" className="btn btn-primary" onClick={onAgree} disabled={!checked || busy}>
            I agree, show the GCash QR
          </button>
        </>
      }
    >
      <div className="policy-body" tabIndex={0} role="region" aria-label="Cancellation and rescheduling policies">
        {sections.map((s) => (
          <section key={s.id} className="policy-section" aria-labelledby={`policy-${s.id}`}>
            <h3 id={`policy-${s.id}`} className="policy-heading">
              {s.title}
            </h3>
            {s.paragraphs.map((p) => (
              <p key={p}>{p}</p>
            ))}
            {s.examples.length > 0 && (
              <>
                <p className="policy-example-label">Example:</p>
                <ul className="policy-examples">
                  {s.examples.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </>
            )}
            <p>{s.closing}</p>
          </section>
        ))}
      </div>

      <label className="policy-check">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        <span>{POLICY_AGREE_LABEL}</span>
      </label>
    </Sheet>
  );
}
