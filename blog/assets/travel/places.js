import { regions } from './regions.js';

export const lang = document.documentElement.lang;
export const t = (ko, en) => lang === 'ko' ? ko : en;
export const number = value => value.toLocaleString(lang);
export const items = value => t(`${number(value)}개 항목`, `${number(value)} ${value === 1 ? 'item' : 'items'}`);

export const countries = regions.map(region => {
  const country = { code: region.code, name: region[lang], ko: region.ko, en: region.en };
  const places = region.places.map(([id, ko, en, lon, lat, count]) => {
    const place = { id, ko, en, name: t(ko, en), country, coords: [lon, lat], count };
    if (region.photo?.id === id) {
      place.photo = {
        thumb: new URL(`photos/${id}-small.webp`, import.meta.url).href,
        src: new URL(`photos/${id}.webp`, import.meta.url).href,
        alt: region.photo[lang]
      };
    }
    return place;
  });
  const visits = region.visits.map(id => places.find(place => place.id === id));
  return { ...country, places, visits, cover: places.find(place => place.photo) };
});
export const places = countries.flatMap(country => country.places);
export const total = list => list.reduce((sum, place) => sum + place.count, 0);
export const photos = places.filter(place => place.photo);
export const camino = ['saint-jean', 'santiago', 'muxia', 'fisterra'];
