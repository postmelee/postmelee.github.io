import { countries, number, t } from './places.js';
import { hasCollection, review } from './collection.js';

const country = countries.find(c => c.code === document.querySelector('[data-country]').dataset.country);
const map = document.getElementById('country-map');
const picker = review?.coverPicker('places');
const count = place => review ? review.selectedPhotos(place).length : place.count;
const amount = n => hasCollection ? t(`사진 ${number(n)}장`, `${number(n)} ${n === 1 ? 'photo' : 'photos'}`)
  : t(`${number(n)}개 항목`, `${number(n)} items`);

function updateHeader() {
  const image = document.getElementById('country-photo');
  image.hidden = !country.coverShot;
  if (country.coverShot) image.src = country.coverShot.photo.thumb;
  const n = country.visits.length;
  document.getElementById('country-stats').textContent =
    t(`${n}곳`, `${n} ${n === 1 ? 'place' : 'places'}`) + ' · ' +
    amount(country.places.reduce((sum, place) => sum + count(place), 0));
}
updateHeader();
if (review) addEventListener('travelcoverschange', updateHeader);

for (const place of country.visits) {
  const card = document.createElement('li');
  card.className = 'album-card';
  const album = document.createElement('a');
  const photo = document.createElement('img');
  photo.className = 'album-cover';
  photo.loading = 'lazy';
  photo.alt = '';
  const title = document.createElement('div');
  title.className = 'album-title';
  title.textContent = place.name;
  const details = document.createElement('div');
  details.className = 'album-artist';
  album.append(photo, title, details);
  const locate = document.createElement('a');
  locate.className = 'city-map muted';
  locate.textContent = t('지도에서 보기 →', 'View on map →');
  locate.href = new URL('#' + place.id, map.href);
  card.append(album, locate);
  const edit = picker?.button(place);
  if (edit) card.append(edit);
  function render() {
    const n = count(place);
    const available = place.cover && n;
    photo.hidden = !available;
    if (available) photo.src = place.cover.photo.thumb;
    album.href = available ? new URL('#album/' + place.id, map.href.split('?')[0]) : locate.href;
    details.textContent = amount(n);
    if (edit) picker.label(edit, place);
  }
  render();
  if (review) addEventListener('travelcoverschange', render);
  document.getElementById('cities').append(card);
}
