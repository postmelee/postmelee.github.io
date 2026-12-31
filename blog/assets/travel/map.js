import { countries, places, t, total, items, number, camino } from './places.js';
import { gallery, hasCollection, isLocal, photosFor, review } from './collection.js';
import { globeStyle, setBasemap } from './map-style.js';
import { photoPins } from './pins.js';

const find = id => document.getElementById(id);
const modes = [...document.querySelectorAll('[data-view]')];
const query = find('query');
const results = find('results');
const selection = find('selection');
const detail = find('detail');
const viewer = find('viewer');
const language = document.querySelector('.language');
const otherLanguage = language.href;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const duration = () => reduce.matches ? 0 : 700;
const visited = countries.filter(c => c.visits.length);
const mapRequested = new URLSearchParams(location.search).get('view') === 'map';
const regionFor = place => countries.find(c => c.code === place.country.code);
const areaCount = n => t(`${n}곳`, `${n} ${n === 1 ? 'area' : 'areas'}`);
const locationOnly = t('사진 없음', 'No photos');
let map;
let ready = false;
let base = mapRequested ? 'map' : 'satellite';
let showing;
let viewerPhotos = gallery;
let gridAlbum;
let gridPage = 0;
let revealInGrid;
let gridQuery = '';
let gridScope = 'grid';
let lastPin;
let highlight;
let selectedId = '';
let pending;
let current;
let previousRegion;

function make(tag, text, cls) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

function button(text, cls, click) {
  const el = make('button', text, cls);
  el.onclick = click;
  return el;
}

function image(shot, alt = '') {
  const img = make('img');
  img.alt = alt;
  img.decoding = 'async';
  img.loading = 'lazy';
  img.src = shot.photo.thumb;
  return img;
}

function thumbnail(shot, list, caption = false) {
  const node = button('', 'cover', () => showPhoto(shot, list));
  const img = image(shot, shot.photo.alt);
  node.append(img);
  if (caption) {
    img.className = 'album-cover';
    node.append(make('div', shot.place.name, 'album-title'), make('div', shot.place.country.name, 'album-artist'));
  }
  return node;
}

function row(label, group, sublabel, cover, shots = null) {
  const el = button('', 'list-row', () => focus(group, { shots }));
  const name = make('span', label);
  if (cover) el.append(image(cover));
  if (sublabel) name.append(make('small', sublabel));
  const count = shots?.length ?? total(group);
  el.append(name, make('span', count ? number(count) : locationOnly, 'amount'));
  return el;
}

function locationRow(place) {
  return row(place.name, [place], place.country.name, place.cover);
}

function address(id = '') {
  const hash = id ? '#' + id : '';
  const search = base === 'map' ? '?view=map' : '';
  if (location.hash !== hash || location.search !== search) history.replaceState(null, '', location.pathname + search + hash);
  language.href = otherLanguage + search + hash;
}

function closePanel() {
  const restoreFocus = selection.contains(document.activeElement);
  selection.hidden = true;
  selectedId = '';
  current = null;
  previousRegion = null;
  highlight?.();
  address();
  if (lastPin?.isConnected) lastPin.focus({ preventScroll: true });
  else if (restoreFocus) map.getCanvas().focus({ preventScroll: true });
  lastPin = null;
}

function stepBack() {
  if (current?.shots && current.place) return focus([current.place]);
  if (current?.child) {
    return focus(current.region.places, { restore: previousRegion });
  }
  closePanel();
}

function paragraph(child) {
  const p = make('p');
  p.append(child);
  detail.append(p);
}

function openAlbum(place, shots, city = false) {
  gridAlbum = { place, shots, city };
  review?.setFilter('');
  gridScope = 'grid';
  gridQuery = place.name;
  gridPage = 0;
  changeView('grid');
}

function details(group, shots, restore) {
  const place = group.length === 1 ? group[0] : null;
  const region = regionFor(group[0]);
  const same = group.every(p => p.country.code === region.code);
  const label = place ? place.name : same ? region.name : t('주변 지역', 'Nearby places');
  const count = shots?.length ?? total(group);
  const amount = count ? items(count) : locationOnly;
  const title = place ? region.name : areaCount(group.length);
  const child = same && (group.length < region.places.length || (!place && !!shots));
  current = { place, region, shots, child, group };
  find('selection-title').textContent = label;
  detail.replaceChildren(make('p', title + ' · ' + amount));

  const parent = shots && place ? place.name : child ? region.name : '';
  const back = parent ? t(`${parent} 전체 보기`, 'Back to ' + parent) : t('닫기', 'Close');
  find('dismiss').title = back;
  find('dismiss').setAttribute('aria-label', back);
  if (parent) paragraph(button('← ' + parent, 'underlined parent', stepBack));
  if (place) {
    if (camino.includes(place.id)) {
      const article = make('a', t('산티아고 순례길 읽기 →', 'Read Camino de Santiago →'));
      article.href = t('../../writing/camino/', '../../../writing/camino/en/');
      paragraph(article);
    }
    if (hasCollection && !place.precise) {
      paragraph(t('이 지역은 시·군 단위로 표시합니다.', 'Photos here share a regional location.'));
    }
    const list = shots ?? photosFor(group);
    if (!list.length) {
      paragraph(count ? t('이곳은 위치별 개수만 표시합니다.', 'Only the item count is shown for this place.')
        : t('선정된 사진이 없어 지역 중심을 표시합니다.', 'No selected photos. The map shows the area centre.'));
    } else if (list.length === 1) {
      detail.append(thumbnail(list[0], hasCollection ? list : gallery));
    } else {
      const strip = make('div', '', 'photo-strip');
      for (const shot of list.slice(0, 12)) strip.append(thumbnail(shot, list));
      detail.append(strip);
      paragraph(button(t(`사진 ${number(list.length)}장 모두 보기 →`, `View all ${number(list.length)} photos →`),
        'underlined all-photos', () => openAlbum(place, list)));
    }
  } else {
    const cover = shots?.[0] ?? (group.includes(region.coverShot?.place) ? region.coverShot : group.find(p => p.cover)?.cover);
    if (cover) {
      const preview = make('div', '', 'region-cover');
      preview.append(thumbnail(cover, shots ?? (hasCollection ? photosFor(group) : gallery)),
        make('p', t(`대표 사진 · ${cover.place.name}`, `Cover · ${cover.place.name}`)));
      detail.append(preview);
    }
    const list = make('div', '', 'list');
    for (const point of [...group].sort((a, b) => b.count - a.count)) {
      const subset = shots?.filter(shot => shot.place === point);
      list.append(row(point.name, [point], same ? '' : point.country.name,
        subset?.[0] ?? point.cover, subset?.length < point.count ? subset : null));
    }
    detail.append(list);
  }
  selection.hidden = false;
  detail.scrollTop = restore?.scroll ?? 0;
  find('announce').textContent = label + ' · ' + amount;
  selectedId = place ? place.id : same && !child ? region.code : '';
  highlight(selectedId, shots?.[0] ?? null);
  if (find('grid').hidden) address(selectedId);
}

function focus(group, options = {}) {
  if (!group.length || !map) return;
  const { instant, shots = null, restore } = options;
  results.hidden = true;
  query.value = '';
  query.blur();
  if (!ready) {
    pending = { group, options };
    return;
  }
  if (!find('grid').hidden) changeView(base);
  if (document.activeElement.matches('.pin')) lastPin = document.activeElement;
  // Remember a country's actual viewport and scroll position while drilling down.
  if (selectedId === group[0].country.code && (group.length < current.region.places.length || shots)) {
    previousRegion = {
      code: selectedId, scroll: detail.scrollTop, center: map.getCenter(), zoom: map.getZoom(),
      width: innerWidth, height: innerHeight, moving: map.isMoving()
    };
  } else if (previousRegion?.code !== group[0].country.code) previousRegion = null;
  map.stop();
  details(group, shots, restore);
  const motion = instant ? 0 : duration();
  if (restore && !restore.moving && restore.width === innerWidth && restore.height === innerHeight) {
    map.easeTo({ center: restore.center, zoom: restore.zoom, duration: motion });
    return;
  }
  const narrow = matchMedia('(max-width: 760px) and (min-height: 541px)').matches;
  // Camera bounds apply to the tip of each pin. Leave a full thumbnail above
  // the northernmost photo, plus room for the open detail panel.
  const panel = selection.getBoundingClientRect();
  const size = parseFloat(getComputedStyle(find('pins')).getPropertyValue('--pin'));
  const padding = {
    left: (narrow ? 0 : panel.right) + size / 2 + 12,
    right: size / 2 + 16,
    top: document.querySelector('.toolbar').getBoundingClientRect().bottom + size + 18,
    bottom: narrow ? innerHeight - panel.top + 12 : Math.min(100, innerHeight * .17)
  };
  const offset = [(padding.left - padding.right) / 2, (padding.top - padding.bottom) / 2];
  const bounds = new maplibregl.LngLatBounds();
  if (shots) {
    for (const shot of shots) bounds.extend(shot.coords);
  } else {
    for (const place of group) {
      if (place.precise && place.shots.length) for (const shot of place.shots) bounds.extend(shot.coords);
      else bounds.extend(place.coords);
    }
  }
  const singlePoint = bounds.getWest() === bounds.getEast() && bounds.getNorth() === bounds.getSouth();
  const detailZoom = shots ? 19 : group.length > 1 ? 12 : group[0].precise && group[0].shots.length ? 17 : 10.5;
  // Sentinel-2 stops at 10 m per pixel. Keep some surroundings visible when
  // approaching a pin from the globe. The viewer can pinpoint it on the street map.
  const maxZoom = base === 'satellite' ? Math.min(detailZoom, Math.max(13, map.getZoom())) : detailZoom;
  const camera = !singlePoint && map.cameraForBounds(bounds, { padding, maxZoom });
  map.easeTo({ ...(camera || { center: bounds.getCenter(), zoom: maxZoom, offset }), duration: motion });
}

function showPhoto(shot, list) {
  showing = shot;
  viewerPhotos = list;
  find('picture').alt = shot.photo.alt;
  find('picture').src = shot.photo.src;
  find('caption').textContent = shot.place.name + ' · ' + shot.place.country.name;
  find('position').textContent = list.length > 1 ? `${number(list.indexOf(shot) + 1)} / ${number(list.length)}` : '';
  find('previous').hidden = find('next').hidden = list.length < 2;
  find('locate').hidden = !map;
  review?.show(shot, list);
  if (!viewer.open) viewer.showModal();
}

function step(delta) {
  const index = (viewerPhotos.indexOf(showing) + delta + viewerPhotos.length) % viewerPhotos.length;
  showPhoto(viewerPhotos[index], viewerPhotos);
}

find('previous').onclick = () => step(-1);
find('next').onclick = () => step(1);
viewer.addEventListener('close', () => {
  if (!find('grid').hidden) revealInGrid?.(showing);
});
find('locate').onclick = () => {
  viewer.close();
  if (base !== 'map') changeView('map');
  focus([showing.place], { shots: showing.place.precise ? [showing] : null });
};
find('credits').onclick = () => find('about').showModal();
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const { top, bottom, left, right } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  });
}
let swipe;
viewer.addEventListener('touchstart', event => { swipe = event.touches.length === 1 ? event.touches[0] : null; });
viewer.addEventListener('touchend', event => {
  if (!swipe) return;
  const dx = event.changedTouches[0].clientX - swipe.clientX;
  const dy = event.changedTouches[0].clientY - swipe.clientY;
  if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
  swipe = null;
});

const normalize = value => value.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[\s·-]/g, '');
const aliases = {
  KR: ['한국'], US: ['USA', '미합중국'], 'nha-trang': ['나트랑'], kasukabe: ['카스카베'],
  seoul: ['서울특별시'], jeju: ['제주도', 'Jeju Island'], seogwipo: ['제주도', 'Jeju Island']
};
function matchingPlaces() {
  const term = normalize(query.value);
  const byCode = countries.find(c => normalize(c.code) === term);
  return entry => {
    if (!term) return true;
    const country = entry.country ?? entry;
    if (byCode) return country.code === byCode.code;
    const names = [country.en, country.ko, ...(aliases[country.code] ?? [])];
    if (entry.country) names.push(entry.en, entry.ko, ...(aliases[entry.id] ?? []));
    return names.some(name => normalize(name).includes(term));
  };
}

const scopes = new Map([
  ['grid', t('전체', 'All')],
  ['grid-precise', t('제주·해외', 'Jeju & abroad')],
  ['grid-regions', t('제주 외 국내', 'Rest of Korea')]
]);

function selectScope(key) {
  gridAlbum = null;
  gridScope = key;
  gridPage = 0;
  gridQuery = '';
  changeView('grid');
}

function gridAddress() {
  if (gridAlbum?.city && !review?.filter) return address('album/' + gridAlbum.place.id);
  address(gridScope + (review?.filter ? '/' + review.filter : ''));
}

function refreshChoices(coversChanged) {
  if (coversChanged && current) {
    details(current.group, current.shots, { scroll: detail.scrollTop });
  }
  if (find('grid').hidden) return;
  if (review.filter) {
    const scroll = find('grid').scrollTop;
    grid();
    find('grid').scrollTop = scroll;
  } else if (coversChanged) {
    for (const img of find('index').querySelectorAll('img[data-place]')) {
      img.src = places.find(p => p.id === img.dataset.place).cover.photo.thumb;
    }
  }
}

// Keep the live DOM and image requests bounded even for a full photo library.
function grid() {
  const city = gridAlbum?.city && gridAlbum.place;
  const back = find('album-parent');
  back.hidden = !city;
  if (city) {
    back.textContent = '← ' + city.country.name;
    back.href = document.querySelector('.toolbar .back').href +
      t('countries/' + city.country.code.toLowerCase() + '/', '../countries/' + city.country.code.toLowerCase() + '/en/');
  }
  find('grid-title').textContent = city ? city.name : t('여행 사진', 'Travel photos');
  gridQuery = query.value;
  for (const el of document.querySelectorAll('[data-scope]')) {
    el.setAttribute('aria-pressed', String(!gridAlbum && el.dataset.scope === gridScope));
  }
  const matches = matchingPlaces();
  const found = gridAlbum ? [gridAlbum.place] : places.filter(place => matches(place) ||
      (review?.filter === 'gaps' && review.coverage?.matchesPlace(place, matches)))
    .filter(place => gridScope === 'grid' || (gridScope === 'grid-precise') === place.precise);
  const areaSet = new Set(found);
  const album = gridAlbum?.shots ?? (found.length === places.length ? gallery
    : review ? gallery.filter(shot => areaSet.has(shot.place)) : photosFor(found));
  const shots = review ? review.filterAlbum(album, matches) : album;
  const count = gridAlbum || review ? shots.length : total(found);
  const areas = review?.filter ? new Set(shots.map(shot => shot.place)).size : found.length;
  const pageSize = 60;
  const tiles = find('tiles');
  const pager = find('pager');
  const pages = Math.ceil(shots.length / pageSize);
  const summary = review?.summary(count);
  find('grid-count').textContent = !found.length ? t('일치하는 장소가 없습니다.', 'No places found.')
    : !count && !review && hasCollection ? areaCount(areas) + ' · ' + locationOnly
    : summary ? summary
    : review?.filter && !count && ['manual', 'scenery'].includes(review.filter)
      ? t('해당 분류에 사진이 없습니다.', 'No photos in this category.')
    : review?.filter && !count ? (review.filter === 'covers'
      ? t('이 목록에서 지정한 대표 사진이 없습니다.', 'No covers chosen in this list.')
      : t('이 목록에서 공개용으로 선택한 사진이 없습니다.', 'No photos selected in this list.'))
    : hasCollection ? `${areaCount(areas)} · ${items(count)}`
      : t(`대표 사진 ${shots.length}장 · ${found.length}곳 · ${items(count)}`,
        `${shots.length} featured photos · ${found.length} areas · ${items(count)}`);

  const previous = button(t('← 이전', '← Previous'), 'underlined', () => renderPage(page - 1));
  const next = button(t('다음 →', 'Next →'), 'underlined', () => renderPage(page + 1));
  const picker = make('select');
  picker.setAttribute('aria-label', t('사진 페이지', 'Photo page'));
  for (let i = 1; i <= pages; i++) {
    picker.append(new Option(`${number(i)} / ${number(pages)}`, String(i)));
  }
  picker.onchange = () => renderPage(picker.selectedIndex);
  pager.replaceChildren(previous, picker, next);
  pager.hidden = pages <= 1;
  let page;
  function renderPage(index) {
    gridPage = page = index;
    previous.disabled = page === 0;
    next.disabled = page >= pages - 1;
    picker.selectedIndex = page;
    tiles.replaceChildren();
    for (const shot of shots.slice(page * pageSize, (page + 1) * pageSize)) {
      const card = make('li', '', 'album-card');
      card.append(thumbnail(shot, shots, true));
      review?.decorate(card, shot);
      tiles.append(card);
    }
    find('grid').scrollTop = 0;
  }
  renderPage(Math.max(0, Math.min(gridPage, pages - 1)));
  if (review) {
    // Reviewing with the arrow keys can span many pages. On closing the
    // viewer, return to the last photo, even if the filtered list changed.
    revealInGrid = shot => {
      const i = shots.indexOf(review.tileShot(shot));
      if (i < 0) return;
      const targetPage = Math.floor(i / pageSize);
      if (targetPage !== gridPage) renderPage(targetPage);
      const target = tiles.children[i % pageSize].querySelector('.cover');
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'nearest' });
    };
  }

  const index = find('index');
  index.replaceChildren();
  if (gridAlbum || review?.filter) return;
  for (const country of countries) {
    const subset = country.places.filter(place => found.includes(place));
    if (!subset.length) continue;
    const detail = make('details');
    detail.open = !!query.value.trim();
    const heading = make('summary', country.name);
    heading.append(make('span', total(subset) ? items(total(subset)) : locationOnly));
    const list = make('div', '', 'cities');
    for (const place of [...subset].sort((a, b) => b.count - a.count)) {
      const pick = row(place.name, [place], '', place.cover);
      if (review) pick.querySelector('img').dataset.place = place.id;
      if (!map && place.shots.length) pick.onclick = () => openAlbum(place, photosFor([place]));
      else if (!map) pick.disabled = true;
      list.append(pick);
    }
    detail.append(heading, list);
    index.append(detail);
  }
}

function search() {
  results.replaceChildren();
  if (!find('grid').hidden) {
    gridPage = 0;
    gridAlbum = null;
    gridAddress();
    return grid();
  }
  const term = query.value.trim();
  const matches = matchingPlaces();
  const regions = countries.filter(matches);
  for (const country of regions) {
    results.append(row(country.name, country.places, areaCount(country.places.length), country.coverShot));
  }
  if (term) for (const point of places.filter(matches)) results.append(locationRow(point));
  if (!results.childElementCount) results.append(make('p', t('일치하는 장소가 없습니다.', 'No places found.')));
  results.hidden = false;
  results.scrollTop = 0;
}

query.addEventListener('input', search);
query.addEventListener('focus', () => { if (find('grid').hidden) search(); });
query.addEventListener('keydown', event => {
  if (event.isComposing || !find('grid').hidden) return;
  if (event.key === 'Enter') results.querySelector('button')?.click();
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    results.querySelector('button')?.focus();
  }
});
results.addEventListener('keydown', event => {
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault();
    if (event.key === 'ArrowUp') (event.target.previousElementSibling ?? query).focus();
    else event.target.nextElementSibling?.focus();
  }
});
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.search')) results.hidden = true;
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('.search')) results.hidden = true;
});
document.addEventListener('keydown', event => {
  if (viewer.open) {
    if (event.key === 'ArrowLeft') step(-1);
    if (event.key === 'ArrowRight') step(1);
  } else if (event.key === 'Escape' && !find('about').open) {
    if (!results.hidden) {
      results.hidden = true;
      query.blur();
    } else if (find('grid').hidden && !selection.hidden) stepBack();
  }
});

function credits() {
  const sources = find('sources');
  sources.replaceChildren();
  if (!find('grid').hidden) return;
  const attribution = base === 'satellite'
    ? [['NASA Blue Marble', 'https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/']]
    : [['Natural Earth', 'https://www.naturalearthdata.com/'], ['geoBoundaries', new URL('boundaries.txt', import.meta.url).href],
       ['OpenFreeMap', 'https://openfreemap.org/'],
       ['© OpenMapTiles', 'https://openmaptiles.org/'], ['© OpenStreetMap', 'https://www.openstreetmap.org/copyright']];
  if (base === 'satellite' && map?.getZoom() >= 3.5) {
    attribution.push(['Sentinel-2 cloudless © EOX', 'https://maps.eox.at/'], ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/']);
  }
  for (const [name, url] of attribution) {
    const link = make('a', name);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noreferrer';
    if (sources.childElementCount) sources.append(' · ');
    sources.append(link);
  }
}

function changeView(mode) {
  const isGrid = mode === 'grid';
  const wasGrid = !find('grid').hidden;
  find('grid').hidden = !isGrid;
  find('world').hidden = isGrid;
  results.hidden = true;
  for (const el of modes) el.setAttribute('aria-pressed', String(el.dataset.view === mode));
  if (isGrid) {
    pending = null;
    query.value = gridQuery;
    gridAddress();
    grid();
  } else {
    if (map && ready) {
      map.resize();
      if (wasGrid) highlight?.(selectedId, current?.shots?.[0] ?? null);
      if (mode !== base) setBasemap(map, mode);
    }
    base = mode;
    if (wasGrid) query.value = '';
    address(selectedId);
    if (ready) limitZoom();
  }
  credits();
  if (map) zoomControls();
}

// MapLibre adjusts the globe's minimum zoom with latitude. Compute the
// equatorial limit from the desired apparent radius under perspective.
function globeZoom(widthRatio, heightRatio) {
  const radius = Math.min(innerWidth * widthRatio, innerHeight * heightRatio);
  const scale = radius / (innerHeight * 1.5);
  const worldRadius = radius * (scale + Math.sqrt(1 + scale * scale));
  return Math.log2(worldRadius * Math.PI / 256);
}

function home() {
  const lat = 30;
  return { center: [112, lat], zoom: globeZoom(.46, .425) + Math.log2(Math.cos(lat * Math.PI / 180)) };
}

function minimumZoom() {
  return map.getMinZoom() + Math.log2(Math.cos(map.getCenter().lat * Math.PI / 180));
}

function limitZoom() {
  if (find('world').hidden) return;
  const extra = Math.max(0, map.getZoom() - minimumZoom());
  const next = globeZoom(.44, .394);
  if (map.getMinZoom() !== next) {
    map.setMinZoom(next);
    // Keep an overview at the same relative size when the screen rotates.
    // Street-level views should keep their zoom on resize.
    const target = extra < .3 ? minimumZoom() + extra : Math.max(minimumZoom(), map.getZoom());
    if (Math.abs(target - map.getZoom()) > .001) map.jumpTo({ zoom: target });
  }
  zoomControls();
}

function zoomControls() {
  find('zoom-out').disabled = map.getZoom() <= minimumZoom() + .001;
  find('zoom-in').disabled = map.getZoom() >= map.getMaxZoom() - .001;
  const legend = find('legend');
  legend.hidden = !find('grid').hidden || base !== 'map';
  const label = map.getZoom() <= 3.25 ? t(`다녀온 ${visited.length}개국`, `${visited.length} countries visited`)
    : map.getZoom() < 5.75 ? t('다녀온 곳', 'Places visited') : t('방문한 주·도시', 'States & cities visited');
  if (legend.textContent !== label) legend.textContent = label;
}

function cityAlbum(id) {
  const place = places.find(p => p.id === id);
  if (!place) return selectScope('grid');
  const list = photosFor([place]);
  openAlbum(place, review ? list.filter(s => s.zoneCover) : list, true);
}

function followAddress() {
  const [key, filter] = location.hash.slice(1).split('/');
  if (key === 'album') return cityAlbum(filter);
  review?.setFilter(filter);
  if (scopes.has(key)) return selectScope(hasCollection ? key : 'grid');
  const country = countries.find(region => region.code === key);
  const place = places.find(place => place.id === key);
  if (country || place) focus(place ? [place] : country.places, { instant: true });
}

function unavailable() {
  map?.remove();
  map = null;
  ready = false;
  for (const el of modes) el.disabled = el.dataset.view !== 'grid';
  find('fallback').hidden = false;
  const [key, filter] = location.hash.slice(1).split('/');
  if (key === 'album') return cityAlbum(filter);
  review?.setFilter(filter);
  const destination = countries.find(c => c.code === key) ?? places.find(p => p.id === key);
  if (hasCollection && scopes.has(key)) gridScope = key;
  gridQuery = destination?.name ?? '';
  changeView('grid');
}

function start() {
  const parent = make('a', '', 'underlined album-parent');
  parent.id = 'album-parent';
  parent.hidden = true;
  find('grid-title').before(parent);
  if (hasCollection) {
    const filters = make('div', '', 'grid-filters');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', t('사진 지역', 'Photo regions'));
    for (const [key, label] of scopes) {
      const filter = button(label, '', () => selectScope(key));
      filter.dataset.scope = key;
      filters.append(filter);
    }
    find('grid-title').after(filters);
    review?.mount(filters, () => {
      if (review.filter === 'gaps' && gridAlbum) {
        gridAlbum = null;
        query.value = '';
      }
      gridPage = 0;
      gridAddress();
      grid();
    }, refreshChoices, showPhoto);
    find('tally').textContent = items(total(places));
    find('library-info').hidden = false;
    find('public-info').hidden = true;
    if (!isLocal) {
      find('library-info').querySelector('p').textContent = t(
        '핀의 숫자는 공개한 사진과 동영상 정지 화면의 수입니다. 선정된 사진이 없는 곳은 검색과 지역 목록에서 확인할 수 있습니다.',
        'Pins count selected photos and video stills. Areas without photos are still available in search and the place index.');
    }
  } else if (isLocal) {
    find('tally').textContent = t('로컬 사진을 열 수 없습니다', 'Local library unavailable');
  } else find('tally').textContent = t(`${items(total(places))} · 대표 사진 ${gallery.length}장`,
    `${items(total(places))} · ${gallery.length} photos`);
  for (const el of modes) el.onclick = () => changeView(el.dataset.view);
  addEventListener('hashchange', followAddress);
  if (!window.maplibregl) return unavailable();
  try {
    map = new maplibregl.Map({
      container: 'map', style: globeStyle(), ...home(), minZoom: globeZoom(.44, .394), maxZoom: 20, maxPitch: 0,
      dragRotate: false, touchPitch: false, attributionControl: false, renderWorldCopies: false,
      maplibreLogo: false, refreshExpiredTiles: false
    });
  } catch {
    return unavailable();
  }
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.getCanvas().setAttribute('aria-label', t('사진 지구본. 방향키로 이동하고 더하기와 빼기로 확대하거나 축소합니다.',
    'Photo globe. Use arrow keys to move and plus or minus to zoom.'));
  map.once('load', () => {
    ready = true;
    if (!map.isMoving()) map.jumpTo(home());
    if (base === 'map') setBasemap(map, base);
    highlight = photoPins(map, find('pins'), (group, shots) => focus(group, { shots }));
    if (pending) focus(pending.group, pending.options);
    else followAddress();
    pending = null;
    if (mapRequested && find('grid').hidden) changeView('map');
    zoomControls();
    credits();
  });
  const notice = make('p', t('상세 지도를 불러오지 못했습니다. 격자에서 지역별 기록을 볼 수 있어요.',
    'Map detail is unavailable. Browse all places in Grid.'), 'map-note glass');
  notice.hidden = true;
  notice.setAttribute('role', 'status');
  find('world').append(notice);
  map.on('error', event => {
    if (event.sourceId === 'earth' || event.sourceId === 'countries' || map.getZoom() >= 3.5) notice.hidden = false;
  });
  map.on('movestart', () => { notice.hidden = true; });
  map.on('sourcedata', event => {
    if (event.sourceId === (base === 'map' ? 'streets' : 'sentinel') && event.tile?.state === 'loaded') notice.hidden = true;
  });
  map.on('zoomend', credits);
  map.on('zoom', zoomControls);
  map.on('resize', limitZoom);
  map.on('click', () => { if (!selection.hidden) closePanel(); });
  find('dismiss').onclick = stepBack;
  find('zoom-in').onclick = () => map.zoomIn();
  find('zoom-out').onclick = () => map.zoomOut();
  find('reset').onclick = () => {
    closePanel();
    query.value = '';
    map.easeTo({ ...home(), bearing: 0, duration: duration() });
  };
  credits();
}
start();
