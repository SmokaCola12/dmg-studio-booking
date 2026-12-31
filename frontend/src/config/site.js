// Studio content shown on the public website.
// Rooms, rates, opening hours, the promo, GCash details, contact details and gallery photos are edited in the admin (/admin),
// so the studio owner can change them without touching code. Everything else lives here.

// "Pay at the studio" on the booking page. Hidden for now: customers pay by GCash. Set to true to bring it back.
// (The server still accepts pay-at-the-studio bookings, and staff can still enter them in the admin.)
const PAY_AT_STUDIO = false;

// The animated "How to book" walkthrough (auto-opening pop-up and the "How to book" buttons). Hidden for now.
// Set to true to bring it back.
export const SHOW_HOW_TO_GUIDE = false;

// The "DMG Studio" title and short description at the top of the booking card on the home page. Hidden for now.
// Set to true to bring it back.
export const SHOW_BOOKING_CARD_HEADER = false;

export const site = {
  payAtStudio: PAY_AT_STUDIO,
  name: 'DMG Studio',
  shortName: 'DMG Studio',
  tagline: 'Rehearsal studios for bands. Amps warm, kit tuned, you just plug in.',
  intro:
    'Backlined studios with a drum kit, amps and PA already up. Bring guitars, sticks and cables, and play. Pick an open hour on the board below and book it from your phone.',

  // Where people find you. The owner can override the contact details below in /admin/content; these are the defaults.
  address: ['10-U-A Baltazar St. Grace Park West, Caloocan, 1405 Metro Manila'],
  landmark: 'Near Global Oil Gas Station • 5th Avenue, C-3 Road',
  // Used for the embedded map and the "Get directions" link. A plain address or place name works.
  mapsQuery: '14.6465996,120.9777696',
  // Where "Open in Maps" and "Get directions" go: the studio's own Google Maps link.
  mapsLink: 'https://maps.app.goo.gl/duA5ygyrf8aVAiRHA?g_st=afm',

  // How people reach you
  phone: '0955 950 0088',
  email: 'dmgperformance@gmail.com',
  messenger: 'https://m.me/61592423610143',
  socials: [{ label: 'Facebook', href: 'https://www.facebook.com/profile.php?id=61592423610143' }],

  // Shown in the "House rules" section (the cancellation rule is added after these automatically)
  houseRules: [
    'Respect Studio Equipment: Handle all instruments, amplifiers, microphones, and studio equipment with care. Do not move or modify equipment without permission.',
    'Start and End on Time: Arrive promptly and vacate the studio at the end of your scheduled session.',
    'Keep the Studio Clean.',
    'Food and Drinks: Keep food away from instruments and electronic equipment. Use covered containers for beverages.',
    'Volume Control: Maintain reasonable sound levels when setting up and between songs. Follow studio staff instructions regarding volume limits.',
    'No Smoking or Vaping: Smoking and vaping are strictly prohibited inside the studio.',
    'Report Damages Immediately: Inform management of any damaged or malfunctioning equipment before and after use.',
    'Security of Personal Belongings: The studio is not responsible for lost or unattended items.',
  ],

  faqs: [
    {
      q: 'Can I record my rehearsal?',
      a: 'Yes. Plug your phone or interface into the mixer for a stereo recording, or ask us for a multitrack demo session when you book.',
    },
    {
      q: 'How do I pay?',
      a: PAY_AT_STUDIO
        ? 'Pay at the studio when you arrive, or pay 50% or 100% by GCash when you book: scan the QR on the booking page, upload a screenshot of your receipt, and the studio confirms it. Your slot is held while you pay, and if you pay 50% the rest is due at the studio.'
        : 'Pay 50% or 100% by GCash when you book. Read and agree to the cancellation policy, scan the QR, then upload a screenshot of your receipt. The studio confirms it and emails you. Your slot is held while you pay, and if you pay 50% the rest is due at the studio.',
    },
    {
      q: 'How does the free hour work?',
      a: 'Book the number of hours in the offer and the next hour is free, as long as that hour is still open. The booking page shows the free hour before you pay.',
    },
    {
      q: 'What if we run late?',
      a: 'You can’t extend a session online. If you want more time, tell the studio first. We can add an hour only if the next slot is still free. If someone booked after you, your session ends on time so theirs can start.',
    },
    {
      q: 'Can I cancel or move my booking?',
      a: 'Yes. Open My booking, enter your booking code and mobile number. You can cancel online until the deadline in the cancellation policy, shown before the GCash QR. To move your booking, tap Change date or time and send a request. The studio confirms it, and your current time stays until then. After the deadline, message the studio. To cancel a booking you already paid for, message the studio too. Late changes may forfeit the slot and partial payment.',
    },
  ],

  // Gallery photos are uploaded in /admin/content. Until the first one is uploaded, these photos of the room show instead
  // (cut from the studio's poster, files in frontend/public/images).
  defaultGallery: [
    { key: 'drums-cove', src: '/images/studio/drums-cove.jpg', thumb: '/images/studio/drums-cove-thumb.jpg', alt: 'The Pearl drum kit under the warm ceiling light, with a PA speaker in the corner' },
    { key: 'bass', src: '/images/studio/bass-hartke.jpg', thumb: '/images/studio/bass-hartke-thumb.jpg', alt: 'Bass guitar in front of the Hartke head and 4x10 cabinet' },
    { key: 'drums', src: '/images/studio/drums-pearl.jpg', thumb: '/images/studio/drums-pearl-thumb.jpg', alt: 'Pearl drum kit in blue sparkle with cymbals' },
    { key: 'keys', src: '/images/studio/keys-laney.jpg', thumb: '/images/studio/keys-laney-thumb.jpg', alt: 'Laney keyboard amp' },
    { key: 'cymbal', src: '/images/studio/cymbal-zildjian.jpg', thumb: '/images/studio/cymbal-zildjian-thumb.jpg', alt: 'Close-up of a Zildjian cymbal' },
    { key: 'bass-head', src: '/images/studio/bass-head.jpg', thumb: '/images/studio/bass-head-thumb.jpg', alt: 'Hartke bass head on its cabinet' },
    { key: 'room-full', src: '/images/studio/room-full.jpg', thumb: '/images/studio/room-full-thumb.jpg', alt: 'The whole rehearsal room with blue curtains' },
    { key: 'lounge', src: '/images/studio/lounge.jpg', thumb: '/images/studio/lounge-thumb.jpg', alt: 'The waiting lounge with a sofa and a window into the room' },
    { key: 'guitar', src: '/images/studio/guitar-boss.jpg', thumb: '/images/studio/guitar-boss-thumb.jpg', alt: 'Electric guitar on a stand next to the BOSS Katana amp' },
  ],
  galleryPlaceholders: ['Drum kit and cymbals', 'Amp wall', 'Mixer and PA'],

  // "Full backline" list under the studio photos (from the studio's promo reel and poster).
  backlineTitle: 'Full backline. Just bring your band.',
  backline: [
    { what: 'Drums', gear: 'Pearl Export 5-piece kit + cymbals' },
    { what: 'Guitar amp', gear: 'BOSS Katana-100 MkII' },
    { what: 'Bass amp', gear: 'Hartke LH1000 head + HyDrive 4x10 cabinet' },
    { what: 'Vocal mics', gear: 'Shure dynamic mics: 2 wired + 3 wireless' },
    { what: 'Speakers', gear: '4 AD vocal speakers' },
    { what: 'Mixer', gear: 'Soundcraft Ui16, 16-channel digital mixer' },
  ],
};
