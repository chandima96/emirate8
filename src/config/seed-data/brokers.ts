/* Sample brokers ΓÇö fictional records for demonstration. */
import { slugify } from '@/lib/utils';
import { im } from '@/config/images';

export const BROKERS = {
  b1: {
    slug: 'omar-haddad',
    name: 'Omar Haddad',
    title: 'Independent Property Consultant',
    agency: null,
    brn: 'Sample BRN 30418',
    brnVerified: true,
    phone: '+971 50 000 0101',
    whatsapp: '+971 50 000 0101',
    email: 'omar.haddad@example.com',
    reraNumber: '30418',
    experience: 9,
    areas: ['Dubai Marina', 'Jumeirah Lake Towers', 'Business Bay', 'Jumeirah Beach Residence'],
    languages: ['English', 'Arabic', 'French'],
    specialties: ['Waterfront Apartments', 'Investment Apartments', 'Off-Plan Properties', 'Residential Leasing'],
    cover: im('dubai-marina'),
    photo: '/images/profile/avatar-omar.svg',
    headline: 'Dubai Marina and JLT apartments for owner-occupiers and investors.',
    bio:
      'I work with buyers, tenants and landlords across Dubai Marina, Jumeirah Lake Towers, JBR and Business Bay. Most of my clients are buying their first apartment in Dubai, building a small rental portfolio, or relocating with a family and renting before they buy.\n\n' +
      'Before the first viewing I send a written brief: your budget, a shortlist of buildings, service charges per square foot, recent comparable sales and realistic rental demand. If a tower has a poor maintenance record or a noisy facing, I will tell you before you spend an afternoon there.\n\n' +
      'As an independent broker I co-broke with other agencies through the Emirate08 network, so you see more of the market than one agency’s stock, and I am paid the same whichever building you choose.',
    /* Everything the public profile shows beyond the basics: read by profileExtras() via appData.portfolio. */
    portfolio: {
      headline: 'Dubai Marina and JLT apartments for owner-occupiers and investors',
      intro:
        'Independent property consultant helping buyers, investors and tenants find the right waterfront apartment, with honest numbers on service charges, rental yields and resale demand before every viewing.',
      location: 'Dubai Marina, Dubai, UAE',
      experience: 9,
      photo: '/images/profile/avatar-omar.svg',
      areas: ['Dubai Marina', 'Jumeirah Lake Towers', 'Business Bay', 'Jumeirah Beach Residence'],
      languages: ['English', 'Arabic', 'French'],
      specialties: ['Waterfront Apartments', 'Investment Apartments', 'Off-Plan Properties', 'Residential Leasing'],
      journey:
        'I moved to Dubai in 2017 and started as a leasing consultant in Jumeirah Lake Towers, handling annual rentals and renewals across the clusters. Two years later I moved into sales with a Marina brokerage, where I learned how much service charges, view corridors and building management differ between towers that look identical in a brochure. In 2021 I went independent so I could advise clients on the whole market rather than one agency’s listings.',
      experienceEntries: [
        { id: 'ex-omar-1', agencyId: null, agencyName: 'Omar Haddad Property Consultancy', position: 'Independent Property Consultant', start: '2021-09', end: '', current: true, desc: 'Buyer and seller representation, investor shortlists and leasing across Dubai Marina, JLT, JBR and Business Bay. Co-brokes through the Emirate08 network.' },
        { id: 'ex-omar-2', agencyId: null, agencyName: 'Bluewater Coast Realty (sample)', position: 'Senior Sales Consultant', start: '2019-04', end: '2021-08', current: false, desc: 'Resale apartments in Dubai Marina and JBR; built the agency’s investor desk for overseas buyers.' },
        { id: 'ex-omar-3', agencyId: null, agencyName: 'Lakeside Homes Real Estate (sample)', position: 'Leasing Consultant', start: '2017-03', end: '2019-03', current: false, desc: 'Annual rentals, renewals and Ejari registration across the Jumeirah Lake Towers clusters.' },
      ],
      clients: ['First-time buyers', 'International investors', 'Relocating families', 'Landlords', 'Tenants'],
      services: [
        'Buyer representation',
        'Seller representation',
        'Resale price guidance',
        'Off-plan launch advisory',
        'Viewing coordination',
        'Leasing and renewals',
        'Mortgage and conveyancing referrals',
        'Snagging inspection coordination',
      ],
      whyPoints: [
        { icon: 'geo-alt', title: 'Building-level knowledge', desc: 'Nine years in the Marina and JLT: which towers are well managed, which facings are quiet, and what service charges really are.' },
        { icon: 'clipboard-check', title: 'A written brief first', desc: 'Shortlist, comparable sales and expected rental yield in writing before you book a single viewing.' },
        { icon: 'shield-check', title: 'Independent advice', desc: 'No in-house stock to push. I co-broke with other agencies so you see the whole market.' },
        { icon: 'chat-dots', title: 'Clear, quick replies', desc: 'Same-day answers on WhatsApp in English, Arabic or French, and video viewings if you are abroad.' },
      ],
      approach:
        'Yes. I start with your budget, timeline and how you will use the property, then shortlist no more than five units with service charges, recent comparable sales and expected rent side by side. For investors I add a simple yield sheet; for off-plan purchases I check the payment plan, escrow registration and the developer’s handover record.',
      areaMeta: {
        'Dubai Marina': { primary: true, note: 'I live here. I know which towers have the best management, the quietest facings and the lowest service charges per square foot.' },
        'Jumeirah Lake Towers': { primary: true, note: 'Where I started in leasing. Strong rental demand near the metro, with good-value one-bedrooms for first-time investors.' },
        'Business Bay': { primary: false, note: 'Canal-front apartments and off-plan launches for investors.' },
        'Jumeirah Beach Residence': { primary: false, note: 'Beachfront family apartments, mainly resale.' },
      },
      credentials: [
        { label: 'Certified Training for Real Estate Brokers', issuer: 'Dubai Real Estate Institute', value: 'SAMPLE-DREI-30418', expires: '2027-05-31', verified: true },
        { label: 'Certified Property Investment Advisor', issuer: 'Sample Property Academy', value: 'SAMPLE-CPIA-2208', expires: '', verified: false },
      ],
      publicPhone: '+971 50 000 0101',
      publicEmail: 'omar.haddad@example.com',
      whatsapp: '+971 50 000 0101',
      preferred: 'whatsapp',
      booking: 'https://calendly.com/example-omar-haddad',
      website: 'https://omar-haddad.example.com',
      socials: [
        { platform: 'Instagram', url: 'https://www.instagram.com/example.omar.haddad' },
        { platform: 'LinkedIn', url: 'https://www.linkedin.com/in/example-omar-haddad' },
        { platform: 'YouTube', url: 'https://www.youtube.com/@example-omar-haddad' },
      ],
      reviewSources: [
        { platform: 'Google Reviews', url: 'https://www.google.com/maps/search/?api=1&query=Omar+Haddad+Property+Consultant+Dubai' },
        { platform: 'Property Finder', url: 'https://www.propertyfinder.ae/en/find-agent' },
        { platform: 'Bayut', url: 'https://www.bayut.com/brokers/' },
      ],
      achievements: [
        { id: 'ac-omar-1', kind: 'Case study', title: 'Paris to Marina keys in six weeks', detail: 'Ran video viewings of four towers for a relocating family, negotiated 4% below asking, and coordinated the mortgage valuation and transfer before they landed.', date: '2026-06', evidence: 'Client consent on file', approved: true },
        { id: 'ac-omar-2', kind: 'Notable transaction', title: 'Five-unit JLT investor portfolio', detail: 'Sourced and let five one-bedroom apartments for an overseas investor, all tenanted within 30 days of transfer.', date: '2025-11', evidence: 'Transfer documents on file', approved: true },
        { id: 'ac-omar-3', kind: 'Professional award', title: 'Co-broker of the Quarter — Emirate08 network (sample)', detail: 'Most completed co-broke transactions across the network in Q3 2026.', date: '2026-10', evidence: 'Platform record', approved: true },
      ],
      defaultSort: 'featured',
      showClosed: true,
      featuredOrder: ['marina-promenade-two-bedroom', 'jbr-sea-view-three-bedroom'],
      isPublic: true,
      searchable: true,
      indexable: true,
      showSocials: true,
      contactMode: 'all',
      cover: im('dubai-marina'),
      coverPos: 50,
    },
  },
  b2: {
    slug: 'priya-nair',
    name: 'Priya Nair',
    title: 'Senior Property Consultant',
    agency: { name: 'Harbourview Properties', website: '' },
    brn: 'Sample BRN 41207',
    brnVerified: true,
    phone: '+971 50 000 0102',
    whatsapp: '+971 50 000 0102',
    email: 'priya.nair@example.com',
    experience: 7,
    areas: ['Dubai Creek Harbour', 'Business Bay'],
    languages: ['English', 'Hindi', 'Malayalam'],
    specialties: ['Off-plan', 'Commercial offices'],
    cover: im('prop-creek-towers'),
    headline: 'Off-plan apartments at Dubai Creek Harbour and fitted offices in Business Bay.',
    bio: 'Priya advises investors on off-plan apartments around Dubai Creek Harbour and on fitted office space in Business Bay, from the first viewing through to handover. She walks clients through payment plans milestone by milestone and keeps them updated on construction progress.',
  },
  b3: {
    slug: 'daniel-whitmore',
    name: 'Daniel Whitmore',
    title: 'Leasing and Sales Broker',
    agency: null,
    brn: 'Sample BRN 27735',
    brnVerified: true,
    phone: '+971 50 000 0103',
    whatsapp: '+971 50 000 0103',
    email: 'daniel.whitmore@example.com',
    experience: 6,
    areas: ['Downtown Dubai', 'City Walk'],
    languages: ['English', 'French'],
    specialties: ['Apartments', 'Rentals', 'First-time buyers'],
    cover: im('downtown-aerial'),
    headline: 'Downtown Dubai apartments for tenants and first-time buyers.',
    bio: 'Daniel focuses on Downtown Dubai apartments for tenants and first-time buyers, with detailed knowledge of the Boulevard buildings and Old Town. He handles the full leasing process ΓÇö offer, tenancy contract and Ejari registration ΓÇö so clients know what to expect at each step.',
  },
  b4: {
    slug: 'fatima-al-suwaidi',
    name: 'Fatima Al Suwaidi',
    title: 'Family Homes Specialist',
    agency: null,
    brn: 'Sample BRN 38862',
    brnVerified: false,
    phone: '+971 50 000 0104',
    whatsapp: '+971 50 000 0104',
    email: 'fatima.alsuwaidi@example.com',
    experience: 5,
    areas: ['Dubai Hills Estate', 'Arabian Ranches'],
    languages: ['Arabic', 'English'],
    specialties: ['Family rentals', 'Townhouses', 'Villas'],
    cover: im('dubai-hills'),
    headline: 'Townhouses and villas near schools and parks.',
    bio: 'Fatima helps families find townhouses and villas near schools and parks, mainly in Dubai Hills Estate and Arabian Ranches. She shortlists homes around school catchments and commute times and arranges back-to-back viewings to save clients time.',
  },
  b5: {
    slug: 'ravi-menon',
    name: 'Ravi Menon',
    title: 'Waterfront Property Advisor',
    agency: { name: 'Palmgate Realty', website: '' },
    brn: 'Sample BRN 45120',
    brnVerified: true,
    phone: '+971 50 000 0105',
    whatsapp: '+971 50 000 0105',
    email: 'ravi.menon@example.com',
    experience: 11,
    areas: ['Palm Jumeirah', 'Jumeirah'],
    languages: ['English', 'Hindi'],
    specialties: ['Villas', 'Waterfront apartments'],
    cover: im('palm-aerial'),
    headline: 'Villas and waterfront apartments on Palm Jumeirah and Jumeirah.',
    bio: 'Ravi represents villa and waterfront apartment owners on Palm Jumeirah and in Jumeirah, and arranges discreet viewings for buyers. He works closely with owners on presentation and pricing before a property is advertised.',
  },
  b6: {
    slug: 'layla-mansour',
    name: 'Layla Mansour',
    title: 'Luxury Residential Broker',
    agency: null,
    brn: 'Sample BRN 33094',
    brnVerified: true,
    phone: '+971 50 000 0106',
    whatsapp: '+971 50 000 0106',
    email: 'layla.mansour@example.com',
    experience: 8,
    areas: ['Al Barari', 'City Walk', 'Dubai Marina'],
    languages: ['English', 'Arabic', 'French'],
    specialties: ['Villas', 'Penthouses'],
    cover: im('cta-dubai-dusk'),
    headline: 'Large family villas and penthouses.',
    bio: 'Layla specialises in large family villas in Al Barari and penthouses across central Dubai. She advises on layout, maintenance and running costs as much as on price, and represents both buyers and owners.',
  },
};
Object.keys(BROKERS).forEach(function (k, i) {
  var b = BROKERS[k];
  b.id = k;
  b.sample = true;
  b.since = 'October 2026';
  b.tone = i % 4;
  b.preferred = 'whatsapp';
  b.showClosed = true;
  b.defaultSort = 'newest';
  b.coverPos = 50;
  b.initials = b.name
    .split(' ')
    .map(function (x) {
      return x[0];
    })
    .slice(0, 2)
    .join('');
  b.independent = !b.agency;
  b.agencyName = b.agency ? b.agency.name : '';
  b.agencyId = b.agency ? slugify(b.agency.name) : '';
  b.intro = b.headline;
  b.isPublic = true;
  b.searchable = true;
  b.showTransactions = true;
  b.featuredOrder = [];
  b.credentials = [{ label: 'RERA broker registration (BRN)', value: b.brn, verified: b.brnVerified }];
});
