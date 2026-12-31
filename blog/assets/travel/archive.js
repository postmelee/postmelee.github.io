import { review } from './collection.js';
import { countries, t } from './places.js';

const find = id => document.getElementById(id);
function node(tag, text, cls) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (cls) element.className = cls;
  return element;
}

const mapLink = (label, id) => {
  const link = node('a', label);
  link.href = find('map-link').href + '#' + id;
  return link;
};

const visited = countries.filter(country => country.visits.length);
const count = visited.reduce((sum, country) => sum + country.visits.length, 0);
find('visit-count').textContent = t(`${visited.length}개국 · ${count}곳`, `${visited.length} countries · ${count} places`);

const picker = review?.coverPicker();
for (const country of visited) {
  const { code, visits, name } = country;
  const card = node('li', '', 'album-card');
  const link = node('a');
  link.href = t(`countries/${code.toLowerCase()}/`, `../countries/${code.toLowerCase()}/en/`);
  const image = node('img', '', 'album-cover');
  image.width = image.height = 360;
  image.alt = '';
  const location = node('div', '', 'album-artist');
  link.append(image, node('div', name, 'album-title'), location);
  card.append(link);
  const edit = picker?.button(country);
  if (edit) card.append(edit);
  find('country-covers').append(card);

  const item = node('li', '', 'recipe-item');
  const summary = node('a', '', 'recipe-link');
  summary.href = link.href;
  const meta = node('span', '', 'recipe-meta');
  const thumb = node('img', '', 'recipe-thumb');
  function renderCover() {
    const shot = country.coverShot;
    image.hidden = thumb.hidden = !shot && !['MX','TH','VN'].includes(code);
    if (!image.hidden) image.src = thumb.src = shot?.photo.thumb ?? new URL(`${code}.svg`, import.meta.url);
    location.textContent = shot?.place.name ?? t(`${visits.length}곳`, `${visits.length} places`);
    const lead = visits.includes(shot?.place) ? shot.place : visits[0];
    const rest = visits.length - 1;
    meta.textContent = lead.name + (rest ? t(` 외 ${rest}곳`, ` + ${rest} more`) : '');
    if (edit) picker.label(edit, country);
  }
  renderCover();
  if (review) addEventListener('travelcoverschange', renderCover);
  thumb.alt = '';
  thumb.width = thumb.height = 64;
  thumb.loading = 'lazy';
  const body = node('span', '', 'recipe-body');
  body.append(node('span', name, 'recipe-title'), meta);
  summary.append(thumb, body);
  item.append(summary);
  find('countries').append(item);
}

if (review) {
  document.querySelector('.travel .topic-links').append(
    node('span', ' · ', 'muted'), mapLink(t('사진 고르기', 'Choose photos'), 'grid/manual'),
    node('span', ' · ', 'muted'), mapLink(t('이번 추천', 'New picks'), 'grid/recommended')
  );
  if (review.coverage) document.querySelector('.travel .topic-links').append(
    node('span', ' · ', 'muted'), mapLink(t('누락 확인', 'Missing places'), 'grid/gaps')
  );

}

// Plan entries are ordinary post links maintained in each language's HTML.
if (find('planned-posts').childElementCount) {
  find('plans-link').hidden = find('plans').hidden = false;
}
