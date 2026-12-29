import { listingSchema as S } from './designer-schema.js';
import { deriveEditor, qualityScore } from './listing-derive.js';

const U = S.util;
const types = Object.values(S.PTYPES).flat();
const text = (value) => (value == null ? '' : String(value));
const decimal = (value) => {
  const n = U.parseDec(value);
  return Number.isFinite(n) ? n : '';
};
const money = (value) => {
  const n = U.parseMoney(value);
  return Number.isFinite(n) ? n / 100 : '';
};
const optionValue = (key, value) => {
  const f = S.FIELDS[key];
  const opts = typeof f?.opts === 'function' ? [] : f?.opts || [];
  return opts.find((o) => o.v === value || o.l.toLowerCase() === text(value).toLowerCase())?.v || '';
};

/** Upgrade old listings without discarding any of their existing fields. */
/**
 * The one title format used whenever AI fills the listing title (autofill and the SEO assistant):
 * "{Bedrooms} {Type} for {Sale|Rent} in {Building}, {Community}", e.g.
 * "2 Bedroom Apartment for Sale in Marina Gate, Dubai Marina". Returns '' when the type or purpose is missing.
 */
export function formatListingTitle(d) {
  d = d || {};
  const typeLabel = S.PTYPE_LABEL[d.ptype];
  const purpose = d.purpose === 'sale' ? 'Sale' : d.purpose === 'rent' ? 'Rent' : '';
  if (!typeLabel || !purpose) return '';
  const words = (s) => text(s).trim().replace(/\s+/g, ' ').replace(/(^|[\s/-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
  const c = S.ctxOf(d);
  // Several answers (e.g. a project selling 1, 2 and 3 bedroom units) are all named in the title.
  const several = (key) => (Array.isArray(d[key + 'Multi']) && d[key + 'Multi'].length > 1 ? d[key + 'Multi'] : null);
  const list = (items) => (items.length > 1 ? items.slice(0, -1).join(', ') + ' & ' + items[items.length - 1] : items[0] || '');
  let beds = '';
  const bedChoices = c.resUnit ? several('bedrooms') : null;
  if (bedChoices) {
    const nums = [...new Set(bedChoices.filter((v) => v !== 'studio').map((v) => decimal(v)).filter((n) => n !== ''))].sort((a, b) => a - b);
    const parts = [...(bedChoices.includes('studio') ? ['Studio'] : []), ...nums.map(String)];
    beds = nums.length ? `${list(parts)} Bedroom` : 'Studio';
  } else if (c.resUnit) {
    if (d.bedrooms === 'studio') beds = 'Studio';
    else {
      const n = decimal(d.bedrooms === 'custom' ? d.bedroomsCustom : d.bedrooms);
      if (n !== '') beds = `${n} Bedroom`;
    }
  }
  // Several unit sizes or types read as plural: "1, 2 & 3 Bedroom Apartments", "Villas & Townhouses".
  const plural = (s) => s.replace(/(\w+)$/, (w) => (/(s|x|sh|ch)$/i.test(w) ? w + 'es' : w + 's'));
  const typeChoices = (several('ptype') || []).map((t) => S.PTYPE_LABEL[t]).filter(Boolean);
  const typeText =
    typeChoices.length > 1 && typeChoices.length <= 3
      ? list(typeChoices.map((t) => plural(words(t))))
      : bedChoices
        ? plural(words(typeLabel))
        : words(typeLabel);
  const building = words(d.proposing ? d.propName : d.buildingName);
  const community = words(d.communityId);
  const sameName = building && community && (building.toLowerCase().includes(community.toLowerCase()) || community.toLowerCase().includes(building.toLowerCase()));
  const head = [beds, typeText, 'for', purpose].filter(Boolean).join(' ');
  const full = [building, sameName ? '' : community].filter(Boolean).join(', ');
  const short = building || community;
  for (const place of [full, short, '']) {
    const title = place ? `${head} in ${place}` : head;
    if (title.length <= 100) return title;
  }
  return head.slice(0, 100);
}

export function hydrateEditor(l) {
  if (l.editor?.version === 2) return l;
  const o = l.offplan || {},
    p = l.permit || {};
  const handover = /Q([1-4])\s+(\d{4})/i.exec(o.handover || '');
  // New drafts start with every choice unanswered; only saved legacy records keep their old fallbacks.
  const legacy = !!l.id;
  const ptype =
    types.find(([key, label]) => label === l.type || key === l.type)?.[0] ||
    (l.type === 'Retail' ? 'shop' : l.type === 'Plot' ? 'residential_plot' : '');
  const d = {
    ...S.defaultData(),
    purpose: l.purpose || '',
    category: /_plot$/.test(ptype) ? 'land' : l.category || (legacy ? 'residential' : ''),
    ptype,
    devStatus: l.completion || '',
    stage: optionValue('stage', o.devStatus),
    txn: '',
    extRef: l.brokerRef || '',
    emirate: l.emirate || '',
    communityId: l.area || '',
    buildingName: l.building || o.project || '',
    developer: o.developer || '',
    unitNo: l.unit || '',
    floorNo: text(l.floor),
    street: l.address || '',
    lat: text(l.coordinates?.lat),
    lng: text(l.coordinates?.lng),
    mapLocation: text(l.mapLocation),
    bedrooms: l.beds === 0 ? 'studio' : text(l.beds),
    bathrooms: text(l.baths),
    unitArea: l.size ? { raw: text(l.size), unit: 'sqft' } : undefined,
    builtUpArea: l.size ? { raw: text(l.size), unit: 'sqft' } : undefined,
    plotArea: l.plot ? { raw: text(l.plot), unit: 'sqft' } : undefined,
    parking: text(l.parking),
    furnishing: optionValue('furnishing', l.furnishing),
    condition: optionValue('condition', l.condition),
    occupancy: optionValue('occupancy', l.occupancy),
    completionYear: text(l.completionYear),
    handoverQ: handover?.[1] || '',
    handoverY: handover?.[2] || '',
    tenure: optionValue('tenure', l.ownership) || (legacy ? 'freehold' : ''),
    askingPrice: text(l.price),
    unitPrice: text(l.price),
    annualRent: text(l.price),
    serviceCharge: text(l.serviceCharge),
    serviceBasis: l.serviceCharge ? 'per_sqft' : '',
    depositBasis: l.deposit ? 'pct' : '',
    deposit: text(l.deposit),
    // Legacy records stored the booking in AED; new drafts leave the basis for the user or AI to choose.
    bookingBasis: o.booking ? 'aed' : '',
    booking: text(o.booking),
    cheques: l.cheques ? [text(l.cheques)] : [],
    title: l.title || '',
    description: l.description || '',
    locHighlights: l.nearbyNote || '',
    tourUrl: l.media?.tour || '',
    permitNo: p.number || '',
    permitExpiry: (p.expiry || '').slice(0, 10),
    decl2: !!l.authorised,
    floorDisplay: legacy ? 'hidden' : '',
  };
  return {
    ...l,
    editor: {
      version: 2,
      legacyAmenities: (l.amenities || []).filter((name) => !Object.values(S.AMENITY).some((a) => a.l === name)),
      d,
      amen: Object.fromEntries(
        Object.entries(S.AMENITY)
          .filter(([, a]) => (l.amenities || []).includes(a.l))
          .map(([id]) => [id, { selected: true, status: 'existing', charge: 'included' }]),
      ),
      custom: [],
      extraTerms: [],
      cheqAmts: {},
      milestones: (o.plan || []).map((m, i) => ({
        id: m.id || 'old-' + i,
        name: m.label,
        mode: 'pct',
        value: text(m.pct),
        trigger:
          m.stage === 'booking'
            ? 'booking'
            : m.stage === 'handover'
              ? 'handover'
              : m.stage === 'post'
                ? 'post'
                : 'construction',
        when: m.due || '',
      })),
    },
  };
}

/** Public "when due" text for milestones without a date (the free-text "Due details" field was removed). */
const DUE_LABEL = { booking: 'On booking', construction: 'During construction', handover: 'On handover', post: 'Post-handover' };

export function editorState(l) {
  const e = hydrateEditor(l).editor;
  return {
    ...e,
    highlights: (l.highlights || []).map((text) => ({ text })),
    photos: (l.photos || []).map((p, i) => ({ ...p, id: p.src, imgType: p.imgType || 'actual' })),
    coverId: l.featured,
    videos: [],
    plans: (l.media?.floorplans || []).map((p) => ({ ...p, name: p.name || p.caption || 'Floor plan' })),
  };
}

/** Project active answers into the existing CMS/public listing shape; hidden answers stay in the draft. */
export function projectListing(l) {
  const derived = deriveEditor(hydrateEditor(l).editor);
  if (derived !== l.editor) l = { ...l, editor: derived };
  const st = editorState(l),
    d = st.d,
    c = S.ctxOf(d);
  const active = new Set(S.activeFieldKeys(c, d));
  const val = (key) => (active.has(key) ? d[key] : '');
  const areaKey = S.basisAreaKey(c);
  const area = U.areaIn(d[areaKey], 'sqft');
  const priceKey = c.rent ? 'annualRent' : c.offInit ? 'unitPrice' : 'askingPrice';
  const multiOf = (key) => (active.has(key) && Array.isArray(d[key + 'Multi']) && d[key + 'Multi'].length > 1 ? d[key + 'Multi'] : null);
  const label = (key) => {
    const opts = S.optsOf(S.FIELDS[key], c, d);
    const chosen = multiOf(key) || [val(key)];
    return chosen.map((v) => opts.find((o) => o.v === v)?.l).filter(Boolean).join(' / ');
  };
  // Upper end of a numeric choice answered with several options (e.g. 1, 2 or 3 bedrooms).
  const choiceMax = (key) => {
    const values = (multiOf(key) || []).map((v) => (v === 'studio' ? 0 : decimal(v))).filter((n) => Number.isFinite(n));
    return values.length > 1 ? Math.max(...values) : '';
  };
  const areaMax = (key) => {
    const v = active.has(key) ? d[key] : null;
    if (!v || U.isBlank(v.rawMax)) return '';
    const n = U.areaIn({ raw: v.rawMax, unit: v.unit }, 'sqft');
    return Number.isFinite(n) ? n : '';
  };
  const moneyMax = (key) => (active.has(key) && !U.isBlank(d[key + 'Max']) ? money(d[key + 'Max']) : '');
  const plan = (c.offInit ? st.milestones || [] : []).map((m) => ({
    id: m.id,
    label: m.name,
    stage:
      m.trigger === 'post'
        ? 'post'
        : m.trigger === 'booking'
          ? 'booking'
          : m.trigger === 'handover'
            ? 'handover'
            : 'construction',
    pct: m.mode === 'pct' ? decimal(m.value) : money(d.unitPrice) > 0 ? (money(m.value) / money(d.unitPrice)) * 100 : 0,
    due: m.trigger === 'date' ? m.when || '' : DUE_LABEL[m.trigger] || '',
  }));
  const amen = Object.entries(st.amen || {})
    .filter(([, a]) => a.selected !== false)
    .map(([id]) => S.AMENITY[id]?.l)
    .filter(Boolean);
  const price = money(val(priceKey));
  const sqftArea = Number.isFinite(area) && area > 0 ? area : null;
  // Service charge: keep both the per-sq-ft rate and the annual total, whichever basis was entered.
  const sc = money(val('serviceCharge'));
  const scBasis = val('serviceBasis');
  const scPerSqft = sc === '' ? '' : scBasis === 'per_sqft' ? sc : sqftArea ? Math.round((sc / sqftArea) * 100) / 100 : '';
  const scAnnual = sc === '' ? '' : scBasis === 'per_year' ? sc : sqftArea ? Math.round(sc * sqftArea) : '';
  const rent = c.rent ? money(d.annualRent) : '';
  const depositPct = c.rent && d.depositBasis === 'pct' ? decimal(d.deposit) : '';
  const depositAed = c.rent
    ? d.depositBasis === 'aed'
      ? money(d.deposit)
      : depositPct !== '' && rent > 0
        ? Math.round((rent * depositPct) / 100)
        : ''
    : '';
  const marketStatus = c.land
    ? d.txn === 'initial' ? 'land-primary' : d.txn === 'resale' ? 'land-resale' : ''
    : c.rent
      ? d.devStatus || ''
      : d.devStatus && d.txn
        ? (d.devStatus === 'offplan' ? 'offplan-' : 'ready-') + (d.txn === 'initial' ? 'primary' : 'resale')
        : '';
  const authority = S.permitAuthority(d.emirate || 'Dubai');
  const quality = qualityScore(l);
  return {
    ...l,
    editor: l.editor,
    purpose: d.purpose,
    category: d.category,
    type: S.PTYPE_LABEL[d.ptype] || '',
    completion: c.land ? 'ready' : d.devStatus,
    emirate: d.emirate || '',
    area: d.communityId || '',
    building: d.proposing ? d.propName || '' : d.buildingName || '',
    unit: d.unitNo || '',
    address: d.street || '',
    coordinates: d.lat && d.lng ? { lat: decimal(d.lat), lng: decimal(d.lng) } : undefined,
    mapLocation: d.mapLocation || '',
    floor: decimal(val('floorNo')),
    floorBand: val('floorBand'),
    size: Number.isFinite(area) ? area : '',
    sizeMax: areaKey ? areaMax(areaKey) : '',
    plot: U.areaIn(val('plotArea'), 'sqft') || '',
    plotMax: areaMax('plotArea'),
    beds: c.resUnit
      ? d.bedrooms === 'studio'
        ? 0
        : decimal(d.bedrooms === 'custom' ? d.bedroomsCustom : d.bedrooms)
      : '',
    baths: c.resUnit ? decimal(d.bathrooms === 'custom' ? d.bathroomsCustom : d.bathrooms) : '',
    parking: c.land ? '' : decimal(d.parking === 'custom' ? d.parkingCustom : d.parking),
    bedsMax: c.resUnit ? choiceMax('bedrooms') : '',
    bathsMax: c.resUnit ? choiceMax('bathrooms') : '',
    parkingMax: c.land ? '' : choiceMax('parking'),
    furnishing: label('furnishing'),
    condition: label('condition'),
    occupancy: label('occupancy'),
    completionYear: decimal(val('completionYear')),
    ownership: label('tenure'),
    view: (val('views') || [])
      .map((v) => S.FIELDS.views.opts.find((o) => o.v === v)?.l)
      .filter(Boolean)
      .join(', '),
    title: val('title') || '',
    description: val('description') || '',
    price,
    priceMax: moneyMax(priceKey),
    priceOnRequest: !c.rent && !!val('priceOnRequest'),
    pricePerSqft: price > 0 && sqftArea ? Math.round(price / sqftArea) : '',
    sizeSqm: sqftArea ? Math.round(sqftArea * S.config.SQM_PER_SQFT) : '',
    subcommunity: d.subcommunity || '',
    tower: d.tower || '',
    developer: (d.proposing ? d.propDeveloper : d.developer) || d.developer || '',
    masterDeveloper: val('masterDeveloper') || '',
    buildingRef: d.buildingRef || '',
    marketStatus,
    transaction: c.sale ? d.txn || '' : '',
    totalFloors: decimal(val('totalFloors')),
    views: (val('views') || []).slice(),
    extraRooms: (val('extraRooms') || []).slice(),
    negotiable: val('negotiable') || '',
    possession: val('possession') || '',
    minTenancy: val('minTenancy') || '',
    handoverDate: val('handoverDate') || '',
    postHandover: c.offInit ? (st.milestones || []).some((m) => m.trigger === 'post') : false,
    depositAed,
    depositPct,
    serviceChargePerSqft: scPerSqft,
    serviceChargeAnnual: scAnnual,
    exclusive: val('exclusive') || '',
    issuingAuthority: authority.name,
    qualityScore: quality.score,
    cheques: c.rent ? (d.cheques || []).join(', ') : '',
    deposit: depositPct,
    availableFrom: c.rent ? (d.availability === 'now' ? 'Immediately' : d.availableFrom || '') : '',
    serviceCharge: scPerSqft,
    serviceChargeMax: val('serviceBasis') === 'per_sqft' ? moneyMax('serviceCharge') : '',
    nearbyNote: val('locHighlights') || '',
    brokerRef: d.extRef || '',
    authorised: !!d.decl2,
    amenities: c.land ? [] : [...new Set([...(l.editor.legacyAmenities || []), ...amen])],
    display: { ...(l.display || {}), portfolioFeatured: d.promotion === 'featured' },
    permit: {
      ...(l.permit || {}),
      number: d.permitNo || '',
      expiry: d.permitExpiry || '',
      url: d.permitUrl || '',
      authority: authority.name,
    },
    media: { ...(l.media || {}), tour: val('tourUrl') || '' },
    // B6 off-plan due diligence: developer-reported progress and the project / escrow references as supplied.
    constructionProgress:
      c.off && !U.isBlank(val('progressPct')) && Number.isFinite(U.parsePct(val('progressPct')))
        ? { pct: U.parsePct(val('progressPct')) / 100, source: val('progressSource') || '', date: val('progressDate') || '' }
        : null,
    projectNumber: String(val('projectNumber') || '').trim(),
    escrowRef: String(val('escrowRef') || '').trim(),
    offplan: {
      ...(l.offplan || {}),
      project: c.off ? (d.proposing ? d.propName : d.buildingName) || '' : '',
      developer: c.off ? (d.proposing ? d.propDeveloper : d.developer) || d.developer || '' : '',
      handover: c.off && d.handoverQ && d.handoverY ? 'Q' + d.handoverQ + ' ' + d.handoverY : '',
      devStatus: label('stage'),
      plan,
    },
  };
}

export function validateEditorStep(n, l, user) {
  const st = editorState(l),
    c = S.ctxOf(st.d);
  const { errs } = S.validateListing(st);
  const keys = new Set(S.activeFieldKeys(c, st.d, n - 1));
  Object.entries(S.WIDGET_KEYS).forEach(([key, step]) => {
    if (step === n - 1) keys.add(key);
  });
  if (n === 2 && !st.d.emirate) errs.emirate = 'Choose an emirate.';
  if (n === 2) {
    keys.add('emirate');
    keys.add('buildingName');
    if (c.off && !st.d.proposing && !String(st.d.buildingName || '').trim())
      errs.buildingName = 'Enter the project name.';
  }
  if (
    n === 6 &&
    (l.media?.videos || []).some(
      (v) => !String(v.title || '').trim() || !v.url || (v.kind === 'link' && !U.parseVideoUrl(v.url)),
    )
  ) {
    errs.videos = 'Give every video a title and a valid YouTube / Vimeo link or uploaded file.';
  }
  if (n === 6 && l.media?.video && !U.parseVideoUrl(l.media.video)) {
    errs['media.video'] = 'Use a YouTube or Vimeo video link.';
    keys.add('media.video');
  }
  if ((n === 3 && !c.typeOk) || (n === 4 && !c.priceReady))
    return [{ key: 'classification', id: 'designer-classification', msg: 'Complete Classification before this step.' }];
  // Up to MAX_PROPERTY_BROKERS (src/lib/propertyBrokers.ts — duplicated here because plain Node tests load this file).
  const brokerCount = Array.isArray(l.brokers) ? new Set(l.brokers.map(String)).size : 0;
  if (n === 7 && (user?.type === 'developer' || user?.type === 'owner') && !l.ownerDirect && !brokerCount) {
    errs.brokers = 'Choose at least one broker for this property.';
    keys.add('brokers');
  }
  if (n === 7 && brokerCount > 5) {
    errs.brokers = 'A property can have at most 5 brokers.';
    keys.add('brokers');
  }
  return Object.entries(errs)
    .filter(([key]) => keys.has(key))
    .map(([key, msg]) => ({
      key,
      id:
        key === 'brokers'
          ? 'f-brokers'
          : key === 'photos'
            ? 'f-photos'
            : key === 'media.video'
              ? 'f-video'
              : 'designer-' + key,
      msg,
    }));
}

export function editorReadiness(l, user) {
  const checks = S.STEPS.slice(0, 7).map((step, i) => ({
    key: 'step-' + (i + 1),
    step: i + 1,
    label: step.title,
    ok: validateEditorStep(i + 1, l, user).length === 0,
  }));
  const complete = checks.every((c) => c.ok);
  checks.push({
    key: 'verified',
    step: 0,
    label: 'Professional credentials verified',
    ok: user?.credentialStatus === 'verified',
  });
  return { checks, complete, publishable: complete && user?.credentialStatus === 'verified' };
}
