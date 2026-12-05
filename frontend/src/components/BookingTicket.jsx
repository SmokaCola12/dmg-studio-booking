import { CodeCard } from './CodeCard.jsx';
import { StatusBadge } from './ui.jsx';
import { bookingEnd, bookingStart, dateLabel, formatPhone, hoursText, paymentLabel, peso, rangeLabel } from '../lib/format.js';
import { PaymentNote, paymentStage } from './PaymentNote.jsx';

export function BookingTicket({ booking, serverTime, onPaymentExpire }) {
  const stage = paymentStage(booking);
  const p = booking.payment;

  return (
    <div className="ticket" style={{ '--room': booking.room?.color }}>
      <CodeCard code={booking.code} color={booking.room?.color} />
      <div className="ticket-body">
        <dl className="review-list">
          <div>
            <dt>Status</dt>
            <dd>
              <StatusBadge status={booking.status} />
            </dd>
          </div>
          <div>
            <dt>Studio</dt>
            <dd>{booking.room?.name}</dd>
          </div>
          <div>
            <dt>Date</dt>
            <dd>{dateLabel(booking.date, { long: true, year: true })}</dd>
          </div>
          <div>
            <dt>Time</dt>
            <dd className="tnum">
              {rangeLabel(bookingStart(booking), bookingEnd(booking))}
              {booking.freeHours > 0 && ` (${hoursText(booking.freeHours)} free)`}
            </dd>
          </div>
          <div>
            <dt>Booked by</dt>
            <dd className="break">
              {booking.name}
              {booking.bandName && `, ${booking.bandName}`}
            </dd>
          </div>
          <div>
            <dt>Mobile</dt>
            <dd className="tnum">{formatPhone(booking.phone)}</dd>
          </div>
          <div>
            <dt>Payment</dt>
            <dd>
              {paymentLabel(booking)}
              {stage && p.amountDue > 0 && <span className="tnum">{` · ${peso(p.amountDue)} online`}</span>}
              {stage === 'paid' && <strong className="paid-mark"> PAID</strong>}
              {!stage && booking.paymentRef && `, ref ${booking.paymentRef}`}
            </dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd className="tnum">{peso(booking.total)}</dd>
          </div>
        </dl>
        <PaymentNote booking={booking} serverTime={serverTime} onExpire={onPaymentExpire} />
      </div>
    </div>
  );
}
