import { useState } from 'react';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { ScrollText } from 'lucide-react';
import { POLICY_AGREE_LABEL, policySections } from '../config/policy.js';

/**
 * Shown over the payment page before the GCash QR is requested. It cannot be dismissed by tapping outside or pressing
 * Escape: the customer either agrees (and the QR appears) or leaves ("Not now") to the booking status page.
 */
export function PolicyDialog({ open, cutoffHours, holdMinutesLeft = 0, onAgree, onBack, busy = false }) {
  const [checked, setChecked] = useState(false);
  const sections = policySections(cutoffHours);

  return (
    <AlertDialog.Root open={open} onOpenChange={() => {}}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="dialog-backdrop" />
        <AlertDialog.Popup className="dialog-popup policy-popup">
          <AlertDialog.Title className="dialog-title policy-title">
            <ScrollText aria-hidden="true" /> Before you pay: please read our policies
          </AlertDialog.Title>
          <AlertDialog.Description className="dialog-desc">
            Your GCash QR appears right after you agree. Cancelling or moving a booking has a deadline.
            {holdMinutesLeft > 0 ? ` Your slot is held for about ${holdMinutesLeft} more ${holdMinutesLeft === 1 ? 'minute' : 'minutes'}.` : ''}
          </AlertDialog.Description>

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

          <div className="dialog-actions policy-actions">
            <button type="button" className="btn btn-outline" onClick={onBack} disabled={busy}>
              Not now
            </button>
            <button type="button" className="btn btn-primary" onClick={onAgree} disabled={!checked || busy}>
              I agree, show the GCash QR
            </button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
