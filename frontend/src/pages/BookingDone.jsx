import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CalendarPlus, MessageCircle, QrCode } from 'lucide-react';
import { BookingTicket } from '../components/BookingTicket.jsx';
import { MyBookingGuide } from '../components/MyBookingGuide.jsx';
import { paymentStage } from '../components/PaymentNote.jsx';
import { downloadIcs } from '../lib/ics.js';
import { useCopy, useStudioInfo } from '../lib/site-data.jsx';
import { api } from '../lib/api.js';

function fromSession(code) {
  try {
    const saved = JSON.parse(sessionStorage.getItem('last_booking') || 'null');
    return saved?.booking?.code === code ? saved : null;
  } catch {
    return null;
  }
}

export default function BookingDone() {
  const info = useStudioInfo();
  const { text: t } = useCopy();
  const { code } = useParams();
  const { state } = useLocation();
  const initial = state?.booking?.code === code ? state : fromSession(code);
  const [booking, setBooking] = useState(initial?.booking || null);
  const [serverTime, setServerTime] = useState(initial?.serverTime || null);

  // Refresh the status in the background (the studio may have confirmed it already).
  const refresh = useCallback(() => {
    if (!initial?.phone) return;
    api
      .lookupBooking(code, initial.phone)
      .then((r) => {
        setBooking(r.booking);
        setServerTime(r.serverTime || null);
      })
      .catch(() => {});
  }, [code, initial?.phone]);
  useEffect(refresh, [refresh]);

  if (!booking) {
    return (
      <div className="page wrap narrow">
        <h1 className="page-title">Check your booking</h1>
        <p className="page-lead">Enter your mobile number to see booking {code}.</p>
        <p style={{ marginTop: 20 }}>
          <Link className="btn btn-dark" to={`/check?code=${encodeURIComponent(code)}`}>
            Look up this booking
          </Link>
        </p>
      </div>
    );
  }

  const pending = booking.status === 'pending';
  const stage = paymentStage(booking);
  const needsPayment = pending && ['awaiting_proof', 'not_received'].includes(stage);
  return (
    <div className="page wrap narrow">
      <h1 className="page-title">{needsPayment ? t['done.titlePay'] : pending ? t['done.titlePending'] : t['done.titleBooked']}</h1>
      <p className="page-lead">
        {needsPayment
          ? 'Your slot is held while you pay. Upload your GCash receipt to keep it.'
          : pending
            ? 'The studio will confirm it soon.'
            : 'See you at the studio.'}
      </p>

      <p className="done-save-note" role="note">
        <strong>Save your booking code</strong>
        Take a screenshot or tap Copy code. You’ll need it, together with your mobile number, to check your booking or cancel it later.
      </p>

      <BookingTicket booking={booking} serverTime={serverTime} onPaymentExpire={refresh} />

      {/* Once the booking is in (not while it still waits for payment): show where to find it again. */}
      <MyBookingGuide show={!needsPayment} />

      <div className="done-actions">
        {needsPayment && (
          <Link className="btn btn-primary" to={`/booking/${booking.code}/pay`} state={{ booking, phone: initial?.phone, serverTime }}>
            <QrCode /> Pay with GCash
          </Link>
        )}
        <button type="button" className="btn btn-dark" onClick={() => downloadIcs(booking, info.address)}>
          <CalendarPlus /> Add to calendar
        </button>
        <a className="btn btn-outline" href={info.messenger} target="_blank" rel="noreferrer">
          <MessageCircle /> Message the studio
        </a>
        <Link className="btn btn-ghost" to="/">
          Back to the home page
        </Link>
      </div>
    </div>
  );
}
