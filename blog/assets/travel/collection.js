import { countries, places, t } from './places.js';
import { selection } from './regions.js';

// The preview server adds the opt-in tag. The public site never requests a
// local library or knows its location on disk.
const folder = new URL('published/', import.meta.url);
export const isLocal = document.querySelector('meta[name="travel-collection"]')?.content === 'local';
async function readCollection() {
  if (!isLocal) return null;
  try {
    const response = await fetch(new URL('library.json', folder), { cache: 'no-store' });
    if (!response.ok) return null;
    const records = await response.json();
    for (const place of places) {
      const row = records[place.id];
      const exact = place.country.code !== 'KR' || place.id === 'jeju' || place.id === 'seogwipo';
      if (!row || row.count !== place.count || !Number.isInteger(row.cover) ||
          row.cover < 0 || row.cover >= row.count || exact !== Array.isArray(row.points)) return null;
      if (exact && (row.points.length !== row.count || row.points.some(([x, y]) =>
        !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 180 || Math.abs(y) > 90))) return null;
    }
    return records;
  } catch {
    return null;
  }
}

const records = selection?.records ?? await readCollection();
export const hasCollection = Boolean(records);
for (const place of places) {
  const row = records?.[place.id];
  place.precise = Boolean(row?.points);
  place.shots = [];
  const size = row ? row.count : Number(!!place.photo);
  for (let i = 0; i < size; i++) {
    const original = place.photo && (!row || row.cover === i);
    const url = folder.href + 'images/' + place.id + '/' + (row?.files?.[i] ?? i) + '.webp';
    const photo = original ? place.photo : {
      src: url, thumb: url, alt: t(`${place.name} 사진 ${i + 1}`, `${place.name}, photo ${i + 1}`)
    };
    place.shots.push({ place, index: i, coords: row?.points?.[i] ?? place.coords, photo });
  }
  place.cover = place.shots[row?.cover ?? 0];
  if (row?.featureCover && place.cover) place.cover.featured = true;
  place.photo = place.cover?.photo;
  // At city scale the pin leads to a real photo. Close up, each item uses its
  // own coordinates. City-only items always share their public town centre.
  place.pin = place.cover?.coords ?? place.coords;
}
for (const country of countries) {
  const cover = selection?.covers[country.code];
  if (cover) country.cover = country.places.find(p => p.id === cover[0]);
  country.cover ??= country.places.filter(p => p.cover).sort((a, b) => b.count - a.count)[0];
  country.coverShot = cover ? country.cover.shots[cover[1]] : country.cover?.cover;
}

export function photosFor(group) {
  // Show a cover per country, then one per town, before repeating any of them.
  const areas = group.map(p => p.cover).filter(Boolean);
  const covers = group.length > 1
    ? countries.map(c => c.coverShot).filter(shot => shot && group.includes(shot.place)) : [];
  const first = new Set([...covers, ...areas]);
  if (!hasCollection) return [...first];
  return [...first].concat(group.flatMap(p => p.shots.filter(shot => !first.has(shot))));
}
// Keep the full grid in the same order while someone is reviewing a page.
export const gallery = photosFor(places);

// Only the loopback preview serves this module and its draft endpoint.
export const review = isLocal && !selection && hasCollection && location.hostname === '127.0.0.1' &&
  document.querySelector('meta[name="travel-review"]')?.content === '1'
  ? await import(new URL('review.js', folder)) : null;
