import assert from 'node:assert/strict';
import { test } from 'node:test';
import { developerExtras, developerFromPortfolio, faqItems, portfolioFromDeveloper } from '../src/lib/brokerProfile';
import { isDeveloperBrokerRow } from '../src/lib/brokerRelation';
import { listingBrokers } from '../src/lib/propertyBrokers';
import { brokerFacts } from '../src/lib/seoAgent/facts';

const company = {
  displayName: 'Harbour Lane Developments',
  slug: 'harbour-lane',
  tagline: 'Waterfront homes across Dubai',
  description: 'A Dubai developer of waterfront apartments and townhouses.',
  location: 'Business Bay, Dubai',
  established: '2009',
  logo: '/media/logo.png',
  website: 'https://harbourlane.example',
  email: 'sales@harbourlane.example',
  phone: '+971 4 000 0000',
  areas: ['Dubai Creek Harbour'],
  projectTypes: ['Apartments'],
  projects: [{ name: 'Creek Vista', location: 'Dubai Creek Harbour', status: 'Completed' }],
  registrationNumber: 'DLD-1234',
  completedProjects: 12,
  unitsDelivered: 3400,
  public: true,
};

test('a developer portfolio starts from the company profile and publishes back to it', () => {
  const portfolio = portfolioFromDeveloper(company, 'Fallback name');
  assert.equal(portfolio.displayName, company.displayName);
  assert.equal(portfolio.slug, 'harbour-lane');
  assert.equal(portfolio.headline, company.tagline);
  assert.equal(portfolio.bio, company.description);
  assert.equal(portfolio.founded, '2009');
  assert.deepEqual(portfolio.specialties, ['Apartments']);

  const mirrored = developerFromPortfolio({ ...portfolio, headline: 'New tagline', isPublic: false }, company);
  assert.equal(mirrored.tagline, 'New tagline');
  assert.equal(mirrored.public, false);
  assert.equal(mirrored.slug, 'harbour-lane');
  assert.equal(mirrored.registrationNumber, 'DLD-1234');
  assert.equal(mirrored.completedProjects, 12);
  assert.deepEqual(mirrored.projects, company.projects);
});

test('developer extras drop empty projects and invalid figures', () => {
  const extras = developerExtras({ projects: [{ name: ' ' }, { name: 'Tower A', location: '', status: '' }], completedProjects: 'x', unitsDelivered: -4 });
  assert.deepEqual(extras.projects, [{ name: 'Tower A', location: '', status: '' }]);
  assert.equal(extras.completedProjects, undefined);
  assert.equal(extras.unitsDelivered, undefined);
});

test('a developer is never listed as a broker on a property card', () => {
  const developer = { id: 7, type: 'developer', name: 'Harbour Lane Developments' };
  assert.deepEqual(listingBrokers({ broker: developer }), []);
  assert.deepEqual(listingBrokers({ broker: { id: 8, type: 'broker', name: 'Sam' } }).map((b) => b.id), [8]);
});

test('developer mirror rows in the brokers collection are recognised', () => {
  assert.equal(isDeveloperBrokerRow({ appData: { accountType: 'developer' } }), true);
  assert.equal(isDeveloperBrokerRow({ appData: { accountType: 'broker', developer: {} } }), false);
  assert.equal(isDeveloperBrokerRow({ appData: { developer: { displayName: 'Old row' } } }), true);
  assert.equal(isDeveloperBrokerRow({ appData: { portfolio: {} } }), false);
});

test('developer FAQ and SEO facts speak about the company and its projects', () => {
  const faq = faqItems({ areas: [{ name: 'Dubai Creek Harbour', primary: true, note: '' }], languages: [], clients: [], specialties: ['Apartments'], approach: '', preferred: 'email', booking: '', active: [], developer: true, projects: company.projects });
  assert.ok(faq.some(([q, a]) => /projects/.test(q) && a.includes('Creek Vista')));
  assert.ok(!faq.some(([q]) => /agency/i.test(q)));

  const facts = brokerFacts({ type: 'developer', name: company.displayName, areas: company.areas, projects: company.projects, completedProjects: 12, agencyName: 'Ignored' });
  assert.equal(facts.kind, 'developer');
  assert.equal(facts.agency, undefined);
  assert.deepEqual(facts.keyProjects, ['Creek Vista']);
  assert.equal(facts.projectsDelivered, 12);
});
