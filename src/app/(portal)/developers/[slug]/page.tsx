import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDeveloper } from '@/lib/cms';
import { listingFromProperty } from '@/lib/server/member-properties';
import { SITE_NAME, SITE_URL, absoluteUrl, jsonLdScript, metaDescription } from '@/lib/siteUrl';

/** Title, description, canonical URL and share image for a developer page (same rules as listings). */
function developerSeo(developer: any) {
  const profile = developer.profile?.developer || {};
  const name = profile.displayName || developer.name;
  const url = absoluteUrl('/developers/' + encodeURIComponent(developer.slug));
  const areas = (Array.isArray(profile.areas) ? profile.areas : []).filter((x: unknown) => typeof x === 'string' && x).slice(0, 3);
  const title = `${name} | Property Developer in the UAE | ${SITE_NAME}`;
  const description = metaDescription(
    profile.description ||
      `${name}, property developer${areas.length ? ' in ' + areas.join(', ') : ' in the UAE'}. View projects, published properties and contact details on ${SITE_NAME}.`,
  );
  const logo = profile.logo || developer.profile?.credentials?.developerLogo?.url || '';
  const image = typeof logo === 'string' && logo && !/^data:/.test(logo) ? absoluteUrl(logo) : '';
  return { name, url, title, description, image };
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const developer = await getDeveloper(slug);
  if (!developer) return { title: 'Developer not found', robots: { index: false, follow: false } };
  const s = developerSeo(developer);
  const images = s.image ? [s.image] : [];
  return {
    title: { absolute: s.title },
    description: s.description,
    alternates: { canonical: s.url },
    robots: { index: true, follow: true, 'max-image-preview': 'large' },
    openGraph: { type: 'profile', siteName: SITE_NAME, title: s.title, description: s.description, url: s.url, ...(images.length ? { images } : {}) },
    twitter: { card: images.length ? 'summary_large_image' : 'summary', title: s.title, description: s.description, ...(images.length ? { images } : {}) },
  };
}

export default async function DeveloperPage({ params }) {
  const { slug } = await params;
  const developer = await getDeveloper(slug);
  if (!developer) notFound();
  const profile = developer.profile?.developer || {};
  const properties = developer.properties.map(listingFromProperty);
  const safeUrl = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : '');
  const socials = (Array.isArray(profile.socials) ? profile.socials : []).filter((s) => safeUrl(s?.url));
  const projects = (Array.isArray(profile.projects) ? profile.projects : []).filter((p) => p?.name);
  const tags = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : []);
  const stats = [
    [profile.established, 'Established'],
    [profile.completedProjects && Number(profile.completedProjects).toLocaleString('en-US'), 'Projects delivered'],
    [profile.unitsDelivered && Number(profile.unitsDelivered).toLocaleString('en-US'), 'Units delivered'],
  ].filter(([v]) => v);
  const s = developerSeo(developer);
  const org = {
    '@type': 'Organization',
    '@id': s.url + '#organization',
    name: s.name,
    url: s.url,
    description: profile.description || undefined,
    logo: s.image || undefined,
    foundingDate: profile.established || undefined,
    email: profile.email || undefined,
    telephone: profile.phone || undefined,
    areaServed: tags(profile.areas).map((name) => ({ '@type': 'Place', name })),
    sameAs: [safeUrl(profile.website), ...socials.map((x) => x.url)].filter(Boolean),
  };
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'ProfilePage', '@id': s.url, url: s.url, name: s.title, mainEntity: { '@id': s.url + '#organization' }, breadcrumb: { '@id': s.url + '#breadcrumb' } },
      org,
      { '@type': 'BreadcrumbList', '@id': s.url + '#breadcrumb', itemListElement: [['Home', SITE_URL + '/'], ['Developers', SITE_URL + '/developers'], [s.name, s.url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) },
      ...(properties.length
        ? [{ '@type': 'ItemList', name: `Published properties from ${s.name}`, itemListElement: properties.slice(0, 20).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: absoluteUrl('/property/' + encodeURIComponent(p.slug)), name: p.title })) }]
        : []),
    ],
  };
  return <div className="wrap py-10"><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} /><p className="eyebrow">Property developer</p><h1 className="h1 mt-3">{profile.displayName || developer.name}</h1>{profile.tagline && <p className="mt-2 text-lg text-ink">{profile.tagline}</p>}<p className="mt-3 max-w-2xl whitespace-pre-line text-muted">{profile.description || 'Published project inventory and developer-direct opportunities across the UAE.'}</p>
    {!!stats.length && <dl className="mt-6 flex flex-wrap gap-8">{stats.map(([v, label]) => <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="font-display text-2xl font-semibold">{v}</dd></div>)}</dl>}
    <div className="mt-6 flex flex-wrap gap-3 text-sm text-muted">{safeUrl(profile.website) && <a className="link" href={safeUrl(profile.website)} rel="noopener" target="_blank">Website</a>}{profile.location && <span>{profile.location}</span>}{profile.phone && <a className="link" href={'tel:' + String(profile.phone).replace(/[^\d+]/g, '')}>{profile.phone}</a>}{profile.email && <a className="link" href={'mailto:' + profile.email}>{profile.email}</a>}{socials.map((s) => <a key={s.url} className="link" href={s.url} rel="noopener" target="_blank">{s.platform}</a>)}{profile.registrationNumber && <span>Reg. no. {profile.registrationNumber}</span>}</div>
    {(!!tags(profile.projectTypes).length || !!tags(profile.areas).length) && <div className="mt-6 space-y-2">{([[tags(profile.projectTypes), 'Builds'], [tags(profile.areas), 'Communities']] as [string[], string][]).filter(([v]) => v.length).map(([v, label]) => <div key={label} className="flex flex-wrap items-center gap-1.5 text-sm"><span className="mr-1 text-muted">{label}:</span>{v.map((x) => <span key={x} className="chip">{x}</span>)}</div>)}</div>}
    {!!projects.length && <section className="mt-10"><h2 className="h2">Key projects</h2><ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{projects.map((p) => <li key={p.name} className="card p-4"><p className="font-semibold">{p.name}</p><p className="mt-1 text-sm text-muted">{[p.location, p.status].filter(Boolean).join(' · ')}</p></li>)}</ul></section>}
    <section className="mt-10"><h2 className="h2">Published properties</h2><div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{properties.map((property) => <Link className="card p-5 hover:border-sage" href={`/property/${property.slug}`} key={property.id}><h3 className="font-display text-lg font-semibold">{property.title}</h3><p className="mt-2 text-sm text-muted">{property.type} · {property.area} · {property.purpose === 'rent' ? 'For rent' : 'For sale'}</p><p className="mt-3 font-semibold">AED {Number(property.price || 0).toLocaleString()}</p></Link>)}{!properties.length && <p className="text-sm text-muted">No published properties yet.</p>}</div></section></div>;
}
