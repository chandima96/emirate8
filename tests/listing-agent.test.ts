import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evidenceFeedback, evidenceProblems, linkAllowed, projectBrochureLabels, urlsIn, type AgentInput } from '../src/lib/listingAgent';
import { cleanListingSuggestions, listingAiOutputSchema, rowsToSuggestions } from '../src/lib/listingAutofill';
import { autofillUploads, brochureText, isListingPdf, printedBrochureAreas } from '../src/lib/listingBrochure';
import { alignBrochureCommunity, applyBrochureCover, brochureCoverIdentity } from '../src/lib/listingAutofillServer';

const page: AgentInput = {
  label: 'Website - example.com',
  page: true,
  blocks: [],
  text: 'Marina Gate 1, Dubai Marina. Price AED 2,450,000. Amenities: Pool, Gym. Brochure: https://dev.example.ae/marina-gate/brochure.pdf. See https://dev.example.ae/project.',
};
const pdf: AgentInput = { label: 'brochure.pdf', page: false, blocks: [], text: null };

test('links: only exact URLs written in a text source', () => {
  assert.deepEqual([...urlsIn([page.text])], ['https://dev.example.ae/marina-gate/brochure.pdf', 'https://dev.example.ae/project']);
  assert.equal(linkAllowed('https://dev.example.ae/project', [page, pdf]), true);
  // A built URL (e.g. carrying private data in the query string) is refused.
  assert.equal(linkAllowed('https://dev.example.ae/project?unit=1203', [page, pdf]), false);
  assert.equal(linkAllowed('https://evil.example.com/', [page, pdf]), false);
  assert.equal(linkAllowed('javascript:alert(1)', [page]), false);
});

test('evidence problems name the answers the route would drop, with their quotes', () => {
  const parsed = {
    sources: [
      {
        label: page.label,
        fields: [
          { key: 'askingPrice', value: '2450000', evidence: 'AED 2,450,000' },
          { key: 'buildingName', value: 'Marina Gate 1', evidence: 'Marina Gate One' },
          { key: 'amenities', value: 'sh_pool', evidence: 'Pool' },
          { key: 'amenities', value: 'sauna', evidence: 'Sauna' },
        ],
        conflicts: [],
      },
      // PDFs have no server-side text, so they are not checked.
      { label: pdf.label, fields: [{ key: 'bedrooms', value: '2', evidence: 'anything' }], conflicts: [] },
    ],
  };
  const problems = evidenceProblems(parsed, [page, pdf]);
  assert.deepEqual(problems, [
    { label: page.label, key: 'buildingName', quote: 'Marina Gate One' },
    { label: page.label, key: 'amenities (sauna)', quote: 'Sauna' },
  ]);
  assert.match(evidenceFeedback(problems), /buildingName: quote "Marina Gate One" was not found/);
  assert.deepEqual(evidenceProblems({ sources: [parsed.sources[0]] }, [{ ...page, text: page.text + ' Marina Gate One. Sauna.' }]), []);
});

test('the agent schema accepts any label; the route schema still restricts them', () => {
  const free = listingAiOutputSchema(false, []) as any;
  const fixed = listingAiOutputSchema(false, ['a', 'b']) as any;
  assert.deepEqual(free.properties.sources.items.properties.label, { type: 'string' });
  assert.deepEqual(fixed.properties.sources.items.properties.label.enum, ['a', 'b']);
});

test('the visual recheck is scoped to multi-unit PDF sources', () => {
  const document = { ...pdf, blocks: [{ type: 'document' }] };
  const fields = [{ key: 'bedrooms', value: '1' }, { key: 'bedrooms', value: '2' }];
  assert.deepEqual(projectBrochureLabels({ sources: [{ label: pdf.label, fields }, { label: page.label, fields }] }, [document, page]), [pdf.label]);
  assert.deepEqual(projectBrochureLabels({ sources: [{ label: pdf.label, fields: fields.slice(0, 1) }] }, [document]), []);
});

test('ANWA ARIA brochure rows reach the listing fields, including a single amenity', () => {
  // Separate TYPE / COUNT, AED / USD and payment-plan columns on brochure page 10.
  const fields = [
    { key: 'buildingName', value: 'ANWA ARIA', evidence: 'ANWA ARIA' },
    { key: 'ptype', value: 'apartment', evidence: 'TOWER RESIDENCES' },
    { key: 'ptype', value: 'duplex', evidence: 'PODIUM DUPLEXES' },
    { key: 'bedrooms', value: 'studio', evidence: 'STUDIO 43' },
    { key: 'bedrooms', value: '2', evidence: '2 BEDROOM 62' },
    { key: 'unitPrice', value: 'AED 1M', evidence: 'AED 1M | USD 272K' },
    { key: 'amenities', value: 'sh_gym', evidence: 'Gymnasium' },
    { key: 'milestones', value: [
      { name: 'During construction', mode: 'pct', value: '60', trigger: 'construction', when: '' },
      { name: 'Upon completion', mode: 'pct', value: '40', trigger: 'handover', when: '' },
    ], evidence: '60% During Construction | 40% Upon Completion' },
  ];
  const { suggestions } = rowsToSuggestions(fields);
  const result = cleanListingSuggestions({ purpose: 'sale', devStatus: 'offplan', txn: 'initial', ...suggestions });
  assert.deepEqual(result.ptypeMulti, ['apartment', 'duplex']);
  assert.deepEqual(result.bedroomsMulti, ['studio', '2']);
  assert.equal(result.unitPrice, '1000000');
  assert.deepEqual(result.amenities, ['sh_gym']);
  assert.deepEqual(result.milestones.map((row) => [row.trigger, row.value]), [['construction', '60'], ['handover', '40']]);
  assert.equal(result.parking, undefined);
  assert.equal(cleanListingSuggestions({ amenities: 'invented' }).amenities, undefined);
});

test('general brochure parking facilities do not imply a private parking amenity', () => {
  const { suggestions } = rowsToSuggestions([
    { key: 'amenities', value: 'covered_parking', evidence: 'Ample parking facilities' },
    { key: 'amenities', value: 'allocated_parking', evidence: 'Car parking' },
    { key: 'amenities', value: 'lounge', evidence: 'Multi-purpose hall' },
    { key: 'amenities', value: 'sh_pool', evidence: 'Swimming pool' },
    { key: 'amenities', value: 'allocated_parking', evidence: 'One assigned parking space per unit' },
  ]);
  assert.deepEqual(cleanListingSuggestions(suggestions).amenities, ['sh_pool', 'allocated_parking']);
});

test('a cover can lead with the parent community in larger print than the advertised project', () => {
  assert.deepEqual(brochureCoverIdentity('Arabian Ranches III', 'RUBA', 'ruba-townhouses-phase-ii.pdf'), { project: 'RUBA', community: 'Arabian Ranches III' });
  assert.deepEqual(brochureCoverIdentity('Seascape', 'Rashid Yachts & Marina', 'sales.pdf'), { project: 'Seascape', community: 'Rashid Yachts & Marina' });
  const duplicated = { buildingName: 'Arabian Ranches III', communityId: 'Arabian Ranches III', subcommunity: 'Ruba', title: 'Arabian Ranches III at Ruba' };
  applyBrochureCover(duplicated, { project: 'Ruba', community: 'Arabian Ranches III' });
  assert.deepEqual(duplicated, { buildingName: 'Ruba', communityId: 'Arabian Ranches III', title: 'Ruba at Arabian Ranches III' });
});

test('small brochures keep their original visual pages and get text under the same attachment index', async () => {
  const titleDeed = new File(['document'], 'deed.txt', { type: 'text/plain' });
  const { PDFDocument } = await import('pdf-lib');
  const original = await PDFDocument.create();
  original.addPage().drawText('Azizi Raffi in Al Furjan');
  const file = new File([new Uint8Array(await original.save())], 'project.PDF', { type: 'application/octet-stream' });
  assert.ok(isListingPdf(file));
  assert.equal(isListingPdf(new File(['photo'], 'image.pdf', { type: 'image/png' })), false);
  const [upload] = await autofillUploads([titleDeed, file], new FormData(), new AbortController().signal);
  const form = await new Response(upload).formData();
  const attached = form.getAll('files') as File[];
  assert.deepEqual(attached.map((f) => f.name), [titleDeed.name, file.name]);
  assert.deepEqual(await attached[1].arrayBuffer(), await file.arrayBuffer());
  assert.match(String(form.get('pdfText:1')), /Azizi Raffi in Al Furjan/);
  assert.equal(form.has('pdfText:0'), false);
  await assert.rejects(autofillUploads([file], new FormData(), AbortSignal.abort()), { name: 'AbortError' });
});

test('autofill groups by serialized size and includes shared context without resubmitting other sources', async () => {
  const files = ['front.jpg', 'back.jpg'].map((name) => new File([new Uint8Array(2_180_000)], name, { type: 'image/jpeg' }));
  const fields = new FormData();
  fields.set('text', '案'.repeat(60_000));
  fields.set('website', 'https://example.com');
  fields.set('profile', '{"displayName":"Test"}');
  const uploads = await autofillUploads(files, fields, new AbortController().signal);
  assert.equal(uploads.length, 2);
  const forms = await Promise.all(uploads.map(async (form) => {
    assert.ok((await new Response(form).blob()).size <= 4_500_000);
    return new Response(form).formData();
  }));
  assert.deepEqual(forms.map((form) => (form.get('files') as File).name), files.map((file) => file.name));
  assert.equal(forms[0].get('website'), fields.get('website'));
  assert.equal(forms[1].has('website'), false);
  assert.equal(forms[1].has('text'), false);
  assert.equal(forms[1].get('includesWebsites'), 'true');
  assert.equal(forms[1].get('profile'), fields.get('profile'));
});

test('an unreadable oversized PDF never falls back to uploading the original', async () => {
  const file = new File([new Uint8Array(5_000_000)], 'unreadable.pdf', { type: 'application/pdf' });
  await assert.rejects(autofillUploads([file], new FormData(), new AbortController().signal), /Could not prepare unreadable\.pdf/);
});

test('small PDFs that exceed the combined page limit keep their source text in separate requests', async () => {
  const { PDFDocument } = await import('pdf-lib');
  const files = [];
  for (const pages of [84, 39]) {
    const pdf = await PDFDocument.create();
    for (let i = 0; i < pages; i++) pdf.addPage();
    pdf.getPage(pages - 1).drawText(`Last page of brochure ${pages}`);
    files.push(new File([new Uint8Array(await pdf.save())], `${pages}.pdf`, { type: 'application/pdf' }));
  }
  const forms = await autofillUploads(files, new FormData(), new AbortController().signal);
  assert.equal(forms.length, 2);
  forms.forEach((form, i) => {
    assert.equal(form.getAll('files').length, 1);
    assert.equal((form.get('files') as File).name, files[i].name);
    assert.ok(String(form.get('pdfText:0')).includes(`Last page of brochure ${i ? 39 : 84}`));
  });
});

test('floor-plan ranges use comparable printed totals and retain later pages in a long brochure', () => {
  const first = 'UNIT Area (m²) Area (ft²)\nSuite Area 64.32 692.34\nBalcony 6.31 67.92\nTotal 70.63 760.26';
  const last = 'UNIT Area (ft2) Area (m2)\nSuite Area 1,733.69 161.07\nBalcony 1,079.19 100.26\nTotal 2,812.88 261.33';
  const text = brochureText([first, 'room dimension '.repeat(5000), last]);
  assert.deepEqual(printedBrochureAreas(text, 'all'), {
    unitArea: { raw: '70.63', unit: 'sqm', rawMax: '261.33' },
    balconyArea: { raw: '6.31', unit: 'sqm', rawMax: '100.26' },
  });
  assert.deepEqual(printedBrochureAreas(text, '3').unitArea, { raw: '261.33', unit: 'sqm' });
  assert.deepEqual(printedBrochureAreas(text, '1,99'), {});
  assert.deepEqual(printedBrochureAreas(text, ''), {});
  assert.ok(text.includes('Total 2,812.88 261.33'));
  assert.ok(text.length <= 60_000);
  assert.equal(brochureText(['', '']), '');
  assert.doesNotMatch(brochureText([first.replace('Total 70.63', 'Total 5')]), /Labelled floor-plan tables/);
});

test('the printed address supports the order of a development and its known district', () => {
  const proposal = { emirate: 'Dubai', communityId: 'Waada', subcommunity: 'Dubai South' };
  alignBrochureCommunity(proposal, 'Sales centre in Dubai South. Introducing Waada.');
  assert.equal(proposal.communityId, 'Waada');
  alignBrochureCommunity(proposal, 'The future of living in WAADA,\nDUBAI SOUTH');
  assert.equal(proposal.communityId, 'Dubai South');
  assert.equal(proposal.subcommunity, 'Waada');
});
