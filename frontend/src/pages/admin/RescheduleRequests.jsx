import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowRight, Info } from 'lucide-react';
import { adminApi } from '../../lib/api.js';
import { Dialog, Field } from '../../components/ui.jsx';
import { bookingEnd, bookingStart, dateLabel, instantLabel, rangeLabel } from '../../lib/format.js';
import { PaymentStageBadge } from './payment-shared.jsx';
import { useAdmin } from './admin-shared.jsx';

/** "Sat, Dec 12, 2 – 4 PM" */
export const slotText = (s) => `${dateLabel(s.date)}, ${rangeLabel(bookingStart(s), bookingEnd(s))}`;

/** Shapes a booking that carries a pending rescheduleRequest like an item from /admin/reschedule-requests. */
export function requestFromBooking(b) {
  const r = b.rescheduleRequest;
  if (!r || r.status !== 'pending') return null;
  return {
    id: r.id,
    bookingId: b.id,
    code: b.code,
    name: b.bandName || b.name,
    current: { date: b.date, startHour: b.startHour, startMinute: b.startMinute || 0, endHour: b.endHour },
    requested: r,
    expiresAt: r.expiresAt,
  };
}

/** Small "Change requested" chip for lists and the booking dialog. */
export function ChangeRequestedChip() {
  return <span className="badge badge-change">Change requested</span>;
}

/** One pending change request: Now, Wants, when the hold ends, and the two big buttons. */
export function RescheduleRequestCard({ request: r, onDecide, stage }) {
  return (
    <li className="rq-card">
      <div className="rq-head">
        <span className="rq-code tnum">{r.code}</span>
        <span className="rq-name">{r.name}</span>
        {stage && <PaymentStageBadge stage={stage} />}
      </div>
      <p className="rq-room">{r.room?.name}</p>
      <div className="rq-times tnum">
        <p>
          <span className="rq-label">Now</span>
          <span>{slotText(r.current)}</span>
        </p>
        <p className="rq-wants">
          <span className="rq-label">
            Wants <ArrowRight aria-hidden="true" />
          </span>
          <span>{slotText(r.requested)}</span>
        </p>
      </div>
      {r.expiresAt && <p className="rq-hold">Held for them until {instantLabel(r.expiresAt)}</p>}
      <div className="rq-actions">
        <button type="button" className="btn btn-outline" onClick={() => onDecide(r, 'decline')}>
          Decline
        </button>
        <button type="button" className="btn btn-dark" onClick={() => onDecide(r, 'approve')}>
          Approve
        </button>
      </div>
    </li>
  );
}

/** "Change requests" block at the top of Today. */
export function RescheduleRequestsSection({ requests, onDecide }) {
  if (!requests?.length) return null;
  return (
    <section className="a-section" aria-labelledby="rq-title">
      <div className="a-section-head">
        <h2 id="rq-title" className="a-h2">
          Change requests <span className="a-count-inline">{requests.length}</span>
        </h2>
      </div>
      <ul className="rq-list">
        {requests.map((r) => (
          <RescheduleRequestCard key={r.id} request={r} stage={r.paymentStage} onDecide={onDecide} />
        ))}
      </ul>
    </section>
  );
}

/**
 * Approve or decline a request, with an optional note to the customer.
 * `target` is { request, mode: 'approve' | 'decline' } or null. The booking keeps its old time until approved.
 */
export function RescheduleDecisionDialog({ target, onClose, onDone }) {
  const { changed } = useAdmin();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Keep the last target while the dialog animates out.
  const [last, setLast] = useState(target);
  if (target && target !== last) {
    setLast(target);
    setNote('');
    setError('');
  }
  const t = target || last;
  if (!t) return null;
  const { request: r, mode } = t;
  const approve = mode === 'approve';

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const body = note.trim() ? { note: note.trim() } : {};
      const res = approve ? await adminApi.approveReschedule(r.id, body) : await adminApi.declineReschedule(r.id, body);
      toast.success(approve ? 'Change approved. The booking moved.' : 'Change declined. The booking keeps its time.');
      changed();
      onDone?.(res.booking);
      onClose();
    } catch (err) {
      if (err.status === 409) {
        // The request is no longer waiting (withdrawn, expired or decided elsewhere). Reload so no stale Approve/Decline stays on screen.
        toast.error(err.message);
        changed();
        try {
          const fresh = await adminApi.booking(r.bookingId);
          onDone?.(fresh.booking || fresh);
        } catch {
          /* the lists were reloaded above; the dialog just closes */
        }
        onClose();
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={approve ? 'Approve this change?' : 'Decline this change?'}
      description={`${r.name}, ${r.code}`}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Go back
          </button>
          <button type="button" className={approve ? 'btn btn-dark' : 'btn btn-danger'} onClick={submit} disabled={busy}>
            {busy ? 'Saving…' : approve ? 'Approve change' : 'Decline change'}
          </button>
        </>
      }
    >
      <div className="rq-dialog">
        <div className="rq-times tnum">
          <p>
            <span className="rq-label">Now</span>
            <span>{slotText(r.current)}</span>
          </p>
          <p className="rq-wants">
            <span className="rq-label">Wants</span>
            <span>{slotText(r.requested)}</span>
          </p>
        </div>
        <p className="field-hint">
          {approve
            ? 'The booking moves to the new time right away and the customer is told.'
            : 'The booking stays at its current time and the held new time opens up.'}
        </p>
        <Field label="Note to customer" optional hint="They see this on My booking.">
          {(p) => <textarea {...p} className="textarea" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
        {error && (
          <div className="notice notice-bad" role="alert">
            <Info /> {error}
          </div>
        )}
      </div>
    </Dialog>
  );
}
