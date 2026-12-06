import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertCircle, CalendarClock, CalendarPlus, CheckCircle2, Hourglass, Info, MessageCircle, QrCode } from 'lucide-react';
import { RescheduleDialog } from '../components/RescheduleDialog.jsx';
import { paymentStage } from '../components/PaymentNote.jsx';
import { api } from '../lib/api.js';
import { BookingTicket } from '../components/BookingTicket.jsx';
import { ConfirmDialog, Field } from '../components/ui.jsx';
import { downloadIcs } from '../lib/ics.js';
import { bookingEnd, bookingStart, dateLabel, instantLabel, rangeLabel } from '../lib/format.js';
import { useCopy, useSite, useStudioInfo } from '../lib/site-data.jsx';
import { HowToBook, claimTour } from '../components/HowToBook.jsx';
import { SHOW_HOW_TO_GUIDE } from '../config/site.js';

export default function CheckBooking() {
  const [params] = useSearchParams();
  const { data: siteData } = useSite();
  const info = useStudioInfo();
  const { text: t } = useCopy();
  const [code, setCode] = useState(params.get('code') || '');
  const [phone, setPhone] = useState('');
  const [booking, setBooking] = useState(null);
  const [serverTime, setServerTime] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  // First visit without a code in the link: show a short animated walkthrough.
  const [tourOpen, setTourOpen] = useState(false);
  useEffect(() => {
    if (params.get('code')) return;
    const t = setTimeout(() => claimTour('find') && setTourOpen(true), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onTourChange = setTourOpen;

  const lookup = async (e) => {
    e.preventDefault();
    if (!code.trim() || !phone.trim()) {
      setError('Enter both your booking code and the mobile number you booked with.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const r = await api.lookupBooking(code.trim(), phone);
      setBooking(r.booking);
      setServerTime(r.serverTime || null);
    } catch (err) {
      setBooking(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // When a payment hold runs out on screen, ask the server what happened to the booking.
  const refreshBooking = useCallback(() => {
    if (!booking) return;
    api
      .lookupBooking(booking.code, phone)
      .then((r) => {
        setBooking(r.booking);
        setServerTime(r.serverTime || null);
      })
      .catch(() => {});
  }, [booking, phone]);

  const cancel = async () => {
    setCancelling(true);
    try {
      const r = await api.cancelBooking(booking.code, phone);
      setBooking(r.booking);
      setConfirmOpen(false);
      toast.success('Booking cancelled');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCancelling(false);
    }
  };

  const withdraw = async () => {
    setWithdrawing(true);
    try {
      const r = await api.withdrawReschedule(booking.code, phone);
      setBooking(r.booking);
      setWithdrawOpen(false);
      toast.success('Request withdrawn. Your booking stays as it is.');
    } catch (err) {
      toast.error(err.message);
      setWithdrawOpen(false);
      refreshBooking();
    } finally {
      setWithdrawing(false);
    }
  };

  // Animated walkthrough for moving a booking; opens the first time the button is used.
  const [moveTourOpen, setMoveTourOpen] = useState(false);
  const [reschedOpen, setReschedOpen] = useState(false);
  const startResched = () => {
    let seen = true;
    try {
      seen = !!localStorage.getItem('dmg-site-resched-tour-seen');
    } catch {
      /* skip the tour if storage is blocked */
    }
    if (seen || !SHOW_HOW_TO_GUIDE) setReschedOpen(true);
    else setMoveTourOpen(true);
  };
  const onMoveTourChange = (open) => {
    setMoveTourOpen(open);
    if (!open) {
      try {
        localStorage.setItem('dmg-site-resched-tour-seen', '1');
      } catch {
        /* not remembered in private mode */
      }
      setReschedOpen(true);
    }
  };

  const cutoff = siteData?.settings.cancel_cutoff_hours;
  // Money already received can only be refunded by the studio, so online cancel is hidden for it.
  // Once money is in, or a receipt was sent, the booking can't be cancelled online (refunds are handled by the studio).
  const payStage = booking ? paymentStage(booking) : '';
  const paidOnline = ['deposit_received', 'paid', 'proof_submitted', 'not_received'].includes(payStage);
  const isActive = booking ? ['pending', 'confirmed'].includes(booking.status) : false;
  const req = booking?.rescheduleRequest || null;
  const reqPending = req?.status === 'pending';
  const currentSlot = booking ? `${dateLabel(booking.date, { long: true })}, ${rangeLabel(bookingStart(booking), bookingEnd(booking))}` : '';

  return (
    <div className="page wrap narrow">
      <HowToBook variant="find" open={tourOpen} onOpenChange={onTourChange} hideKey="find" />
      <div className="book-title-row">
        <h1 className="page-title">{t['check.title']}</h1>
        {SHOW_HOW_TO_GUIDE && (
          <button type="button" className="day-view-help" onClick={() => setTourOpen(true)}>
            How to find it
          </button>
        )}
      </div>
      <p className="page-lead">Use the code you got when you booked, plus the mobile number you booked with.</p>

      <form className="lookup-form" onSubmit={lookup} noValidate>
        <Field label="Booking code">
          {(p) => (
            <input
              {...p}
              className="input code-input"
              placeholder="BK-XXXXXX"
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              enterKeyHint="next"
            />
          )}
        </Field>
        <Field label="Mobile number">
          {(p) => (
            <input
              {...p}
              className="input"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="0917 123 4567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              enterKeyHint="search"
            />
          )}
        </Field>
        <button type="submit" className="btn btn-dark" disabled={loading} style={{ minHeight: 46 }}>
          {loading ? 'Looking…' : 'Find booking'}
        </button>
      </form>

      {info.messenger && (
        <p className="bk-note" style={{ marginTop: 14 }}>
          Lost your code? <a href={info.messenger} target="_blank" rel="noreferrer">Message the studio</a> with your name and mobile number and we’ll find it.
        </p>
      )}

      {error && (
        <div className="notice notice-bad" style={{ marginTop: 16 }} role="alert">
          <AlertCircle /> {error}
        </div>
      )}

      {booking && (
        <>
          <BookingTicket booking={booking} serverTime={serverTime} onPaymentExpire={refreshBooking} />
          {reqPending && (
            <section className="change-card" aria-labelledby="change-title">
              <h2 id="change-title" className="change-title">
                <Hourglass aria-hidden="true" /> Change requested
              </h2>
              <p className="change-when tnum">
                {dateLabel(req.date, { long: true })}, {rangeLabel(bookingStart(req), bookingEnd(req))}
              </p>
              <p className="change-line">Waiting for the studio. Your current time stays until they confirm.</p>
              {req.expiresAt && <p className="change-line">Held for you until {instantLabel(req.expiresAt)}.</p>}
              {booking.canWithdrawRequest && (
                <button type="button" className="btn btn-outline change-btn" onClick={() => setWithdrawOpen(true)}>
                  Withdraw request
                </button>
              )}
            </section>
          )}
          {req && ['approved', 'declined', 'expired'].includes(req.status) && (
            <div className={`notice ${req.status === 'approved' ? 'notice-ok' : ''}`} style={{ marginTop: 16 }} role="status">
              {req.status === 'approved' ? <CheckCircle2 /> : <Info />}
              <span>
                {req.status === 'approved' && 'Your booking was moved to the new time.'}
                {req.status === 'declined' && `The studio could not move your booking. You keep ${currentSlot}.`}
                {req.status === 'expired' && `Your request expired. You keep ${currentSlot}.`}
                {req.staffNote && <span className="break"> Studio note: {req.staffNote}</span>}
              </span>
            </div>
          )}
          <div className="done-actions">
            {booking.status === 'pending' && ['awaiting_proof', 'not_received'].includes(payStage) && (
              <Link className="btn btn-primary" to={`/booking/${booking.code}/pay`} state={{ booking, phone: booking.phone || phone, serverTime }}>
                <QrCode /> Pay with GCash
              </Link>
            )}
            {['pending', 'confirmed'].includes(booking.status) && (
              <button type="button" className="btn btn-dark" onClick={() => downloadIcs(booking, info.address)}>
                <CalendarPlus /> Add to calendar
              </button>
            )}
            {!reqPending && (booking.canReschedule ?? booking.canCancel) && siteData && (
              <button type="button" className="btn btn-outline" onClick={startResched}>
                <CalendarClock /> Change date or time
              </button>
            )}
            {booking.canCancel && !paidOnline && (
              <button type="button" className="btn btn-outline" onClick={() => setConfirmOpen(true)}>
                Cancel this booking
              </button>
            )}
          </div>
          {isActive && paidOnline && (
            <div className="notice" style={{ marginTop: 16 }}>
              <Info />
              <span>
                {['deposit_received', 'paid'].includes(payStage) ? 'You’ve already paid' : 'You’ve already sent a receipt'}, so this booking can’t be cancelled online. To cancel it, message the studio.
                {cutoff !== undefined && ` Cancellations are accepted at least ${cutoff} hours before the start time.`}
                {info.messenger && (
                  <>
                    {' '}
                    <a className="btn btn-outline btn-sm" style={{ marginTop: 10, minHeight: 44 }} href={info.messenger} target="_blank" rel="noreferrer">
                      <MessageCircle /> Message the studio
                    </a>
                  </>
                )}
              </span>
            </div>
          )}
          {isActive && !paidOnline && !booking.canCancel && cutoff !== undefined && (
            <div className="notice" style={{ marginTop: 16 }}>
              <Info />
              <span>
                Requesting a change or cancelling online closes {cutoff} hours before the start time. To change or cancel now, message the studio.
              </span>
            </div>
          )}
          <ConfirmDialog
            open={withdrawOpen}
            onOpenChange={setWithdrawOpen}
            title="Withdraw this request?"
            description={`Your booking stays on ${currentSlot}. The held new time opens up for other bands.`}
            confirmLabel={withdrawing ? 'Withdrawing…' : 'Withdraw request'}
            cancelLabel="Keep request"
            onConfirm={withdraw}
            busy={withdrawing}
          />
          <HowToBook variant="resched" open={moveTourOpen} onOpenChange={onMoveTourChange} />
          {siteData && reschedOpen && (
            <RescheduleDialog
              key={`${booking.date}-${booking.startHour}-${booking.startMinute || 0}`}
              open={reschedOpen}
              onOpenChange={setReschedOpen}
              booking={booking}
              phone={phone}
              settings={siteData.settings}
              today={siteData.now.date}
              onMoved={setBooking}
            />
          )}
          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Cancel this booking?"
            description={`${booking.room?.name}, ${dateLabel(booking.date)}, ${rangeLabel(bookingStart(booking), bookingEnd(booking))}. The slot opens up for other bands right away.`}
            confirmLabel={cancelling ? 'Cancelling…' : 'Cancel booking'}
            onConfirm={cancel}
            busy={cancelling}
            danger
          />
        </>
      )}
    </div>
  );
}
