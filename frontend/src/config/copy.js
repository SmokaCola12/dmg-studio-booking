// Every site-wide text the owner can edit in /admin/content (Studio page).
// The strings here are the built-in defaults: nothing changes for visitors until someone saves an edit.
// Plain text only. Keys are `section.name` and are stored by the server, so do not rename a key once it is in use.
// Left out on purpose: the studio name, the Maps link, and anything built from settings (hours, promo, "right now",
// the cancellation rule). Those cannot be edited here.

import { site } from './site.js';

export const FAQ_LIMITS = { items: 15, q: 150, a: 800 };
export const RULE_LIMITS = { items: 12, each: 300 };

// Groups shown (in this order) as collapsible sections in the admin.
export const COPY_GROUPS = [
  { id: 'homeTop', title: 'Home top' },
  { id: 'homeSections', title: 'Home sections' },
  { id: 'chrome', title: 'Header and footer' },
  { id: 'booking', title: 'Booking pages' },
  { id: 'tour', title: 'How-to-book walkthrough' },
];

const S = 60; // nav, buttons, headings
const L = 300; // leads, taglines, longer lines
const W = 160; // walkthrough lines

// Walkthrough steps. The step order and count are fixed; only the words are editable.
export const TOUR_DEFAULTS = {
  home: [
    { title: 'Pick a day on the calendar', line: 'A dot means the day still has open times. Greyed days are full or closed.' },
    { title: 'Choose your studio and hours', line: 'Only times that fit can be picked.' },
    { title: 'Tap a start time', line: 'Open times only. Then press Book now.' },
    { title: 'Or tap an empty hour below', line: 'On the schedule, gaps are open. Colored bars are taken.' },
    { title: 'Add your details, confirm', line: 'You get a booking code. Find it later in My booking.' },
  ],
  book: [
    { title: 'Pick a studio', line: 'Each studio has its own price and size.' },
    { title: 'Pick a day on the calendar', line: 'A dot means the day still has open times. Greyed days are full or closed.' },
    { title: 'Choose how many hours', line: 'Only times that fit can be picked.' },
    { title: 'Tap a start time', line: 'Open times only. Then press Continue.' },
    { title: 'Add your details, confirm', line: 'You get a booking code. Find it later in My booking.' },
  ],
  find: [
    { title: 'Enter your booking code', line: 'It starts with BK- and was shown when you booked.' },
    { title: 'Enter your mobile number', line: 'The same number you booked with.' },
    { title: 'Tap Find booking', line: 'See your booking, or cancel it if plans change.' },
  ],
  resched: [
    { title: 'Find your booking, tap Change time', line: 'Same studio, same hours. Only the day and start move.' },
    { title: 'Pick a new day and start time', line: 'Open times only. Your own slot is shown as yours.' },
    { title: 'Done, it is moved', line: 'Same booking code. Add the new time to your calendar.' },
  ],
};

const TOUR_NAMES = {
  home: 'Home page',
  book: 'Booking page',
  find: 'My booking: find it',
  resched: 'My booking: change time',
};

/** Key for a walkthrough step text, e.g. tourKey('home', 0, 'title') -> 'tour.homeStep1Title'. */
export const tourKey = (variant, index, part) =>
  `tour.${variant}Step${index + 1}${part === 'title' ? 'Title' : 'Line'}`;

const e = (group, key, label, def, maxLength, sub) => ({ group, key, label, default: def, maxLength, sub });

const tourEntries = Object.entries(TOUR_DEFAULTS).flatMap(([variant, steps]) =>
  steps.flatMap((s, i) => [
    e('tour', tourKey(variant, i, 'title'), `Step ${i + 1} title`, s.title, S, TOUR_NAMES[variant]),
    e('tour', tourKey(variant, i, 'line'), `Step ${i + 1} line`, s.line, W, TOUR_NAMES[variant]),
  ]),
);

export const COPY_FIELDS = [
  // Home top
  e('homeTop', 'home.heroKicker', 'Small label above the title', site.name, S),
  e('homeTop', 'home.heroTitle', 'Main title', 'Book a Session', S),
  e('homeTop', 'home.heroLead', 'Lead, first part', 'Select your preferred', L),
  e('homeTop', 'home.heroLeadStrong', 'Lead, bold part', 'rehearsal date & time', S),
  e('homeTop', 'home.heroLeadNext', 'Lead, second line', 'Then, enter your booking details on the next page.', L),
  e('homeTop', 'home.intro', 'Studio intro (booking card)', site.intro, L),
  e('homeTop', 'home.boardHint', 'Schedule board hint', 'The live board. Tap an open hour to start booking it.', L),
  e('homeTop', 'home.rescheduleNudge', 'Reschedule link', 'Need to reschedule? Move your booking', S),
  e('homeTop', 'home.promoNote', 'Promo note', 'Added to your booking automatically whenever the next hour is open.', L),

  // Home sections
  e('homeSections', 'home.galleryKicker', 'Gallery small label', 'The studios, as they are', S),
  e('homeSections', 'home.galleryTitle', 'Gallery title', 'Inside the studio', S),
  e('homeSections', 'home.rulesKicker', 'House rules small label', 'Before you come', S),
  e('homeSections', 'home.rulesTitle', 'House rules title', 'House rules', S),
  e('homeSections', 'home.faqKicker', 'FAQ small label', 'FAQ', S),
  e('homeSections', 'home.faqTitle', 'FAQ title', 'Questions', S),
  e('homeSections', 'home.visitKicker', 'Visit small label', 'Find the door', S),
  e('homeSections', 'home.visitTitle', 'Visit title', 'Visit', S),
  e('homeSections', 'home.directionsBtn', 'Directions button', 'Get directions', S),
  e('homeSections', 'home.callBtn', 'Call button', 'Call', S),
  e('homeSections', 'home.messengerBtn', 'Messenger button', 'Messenger', S),

  // Header and footer
  e('chrome', 'nav.visit', 'Header: Visit link', 'Visit', S),
  e('chrome', 'nav.myBooking', 'Header: My booking link', 'My booking', S),
  e('chrome', 'nav.book', 'Header: Book button', 'Book', S),
  e('chrome', 'footer.tagline', 'Footer tagline', site.tagline, L),
  e('chrome', 'footer.findUs', 'Footer heading: address', 'Find us', S),
  e('chrome', 'footer.talkToUs', 'Footer heading: contact', 'Talk to us', S),
  e('chrome', 'footer.follow', 'Footer heading: social', 'Follow', S),
  e('chrome', 'footer.messengerLine', 'Footer Messenger link', 'Message us on Messenger', S),
  e('chrome', 'footer.myBooking', 'Footer: My booking link', 'My booking', S),

  // Booking pages
  e('booking', 'book.title', 'Book page title', 'Book', S),
  e('booking', 'book.studioTitle', 'Book: studio block', 'Studio', S),
  e('booking', 'book.lengthTitle', 'Book: length block', 'How long', S),
  e('booking', 'book.dateTitle', 'Book: date block', 'Date and time', S),
  e('booking', 'book.whoTitle', 'Book: details block', 'Who’s coming', S),
  e('booking', 'book.paymentTitle', 'Book: payment block', 'Payment', S),
  e('booking', 'book.summaryTitle', 'Book: summary card', 'Your booking', S),
  e('booking', 'check.title', 'My booking page title', 'My booking', S),
  e('booking', 'done.titleBooked', 'Done page title: confirmed', 'You’re booked', S),
  e('booking', 'done.titlePending', 'Done page title: waiting for studio', 'Booking sent to the studio', S),
  e('booking', 'done.titlePay', 'Done page title: payment due', 'Finish your payment', S),
  e('booking', 'pay.title', 'Payment page title', 'Pay with GCash', S),
  e('booking', 'pay.titleLate', 'Payment page title: already paid', 'Already paid?', S),
  e('booking', 'pay.titleView', 'Payment page title: view only', 'Your payment', S),
  e('booking', 'pay.sentTitle', 'Payment: receipt received', 'Thanks, your receipt is in', S),

  ...tourEntries,
];

export const COPY_DEFAULTS = Object.fromEntries(COPY_FIELDS.map((f) => [f.key, f.default]));

/** Built-in FAQ list. Pay-at-studio wording is kept in site.js. */
export const DEFAULT_FAQS = site.faqs;
export const DEFAULT_RULES = site.houseRules;
