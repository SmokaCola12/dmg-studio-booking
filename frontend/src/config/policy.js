// The cancellation and rescheduling policy shown to customers before they scan the GCash QR.
// The number of hours is NOT written here: it comes from the "Online cancellation and rescheduling close" setting in the admin, so
// what the customer reads is always the rule the server actually enforces.

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const FRIDAY = 5;

/** "Wednesday" for a 48 hour rule on a Friday booking; null when the cutoff is not a whole number of days. */
function cutoffDay(hours) {
  if (!Number.isInteger(hours) || hours <= 0 || hours % 24 !== 0 || hours > 24 * 6) return null;
  return DAYS[(FRIDAY - hours / 24 + 7) % 7];
}

/**
 * Both policies as plain data: [{ id, title, paragraphs: [string], examples: [string] }].
 * Paragraphs come before the examples, then `closing` ends the section.
 */
export function policySections(cutoffHours) {
  const h = Number.isInteger(cutoffHours) && cutoffHours > 0 ? cutoffHours : 48;
  const hours = `${h} hours`;
  const day = cutoffDay(h);

  return [
    {
      id: 'cancellation',
      title: 'Schedule Cancellation Policy',
      paragraphs: [
        `To support effective planning and resource allocation, all cancellation requests must be submitted at least ${hours} prior to the scheduled date and time. Cancellation requests received less than ${hours} before the scheduled reservation will not be accepted.`,
        'Non-compliance with this policy may result in the forfeiture of the reserved slot and any applicable partial payment.',
      ],
      examples: day
        ? [`If an activity is scheduled for 10:00 AM on Friday, any cancellation request must be submitted no later than 10:00 AM on ${day}.`]
        : [],
      closing:
        'This policy helps minimize disruption, optimize resource utilization, and ensure fair access to scheduling opportunities for all stakeholders.',
    },
    {
      id: 'rescheduling',
      title: 'Rescheduling Policy',
      paragraphs: [
        `To support effective planning, resource allocation, and fair scheduling practices, all rescheduling requests must be submitted at least ${hours} prior to the scheduled date and time.`,
        `Rescheduling requests received less than ${hours} before the scheduled reservation will not be accommodated and the existing reservation will remain in effect. If the scheduled activity cannot proceed, it will be treated in accordance with the Schedule Cancellation Policy.`,
        'Rescheduling is subject to the availability of alternative dates and times. Approval of a rescheduling request is not guaranteed until confirmation has been provided by the studio administrator.',
        'Failure to comply with this policy may result in the forfeiture of the reserved slot and any applicable partial payment.',
      ],
      examples: day
        ? [
            `If an activity is scheduled for 10:00 AM on Friday, any request to reschedule must be submitted no later than 10:00 AM on ${day}.`,
            `A rescheduling request submitted after 10:00 AM on ${day} will not be accepted.`,
          ]
        : [],
      closing:
        'This policy helps minimize operational disruptions, optimize resource utilization, and ensure equitable access to scheduling opportunities for all stakeholders.',
    },
  ];
}

export const POLICY_AGREE_LABEL = 'I have read and agree to the Schedule Cancellation Policy and the Rescheduling Policy.';

const key = (code) => `policy-ok-${code}`;

/** Whether this browser already agreed for this booking (kept for the tab session only). */
export function policyAlreadyAccepted(code) {
  try {
    return sessionStorage.getItem(key(code)) === '1';
  } catch {
    return false;
  }
}

export function rememberPolicyAccepted(code) {
  try {
    sessionStorage.setItem(key(code), '1');
  } catch {
    /* private mode: they will be asked again after a reload, which is fine */
  }
}
