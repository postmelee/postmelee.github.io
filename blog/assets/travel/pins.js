import { countries, places, total, number, items, t } from './places.js';

function center(group) {
  const weight = total(group);
  if (!weight) return group[0].pin;
  return [0, 1].map(i => group.reduce((sum, p) => sum + p.pin[i] * p.count, 0) / weight);
}

// Once per zoom level, bucket nearby photos in Web Mercator space. Moving the
// map only projects the buckets near the screen, not every photo in the library.
export function localEntries(level, selected) {
  const entries = [];
  const scale = 512 * 2 ** level / 36;
  for (const place of places) {
    if (!place.count) continue;
    // A private review plan freezes membership at z14. At higher zooms
    // keep the original points so the reviewer can still inspect each photo.
    if (place.zones && level === 14 && place.precise) {
      for (const zone of place.zones) {
        const cover = selected && zone.shots.includes(selected) ? selected : zone.preview;
        entries.push({ id: place.id + ':zone:' + zone.number, places: [place],
          coords: cover.coords, cover, shots: [cover, ...zone.shots.filter(s => s !== cover)],
          count: zone.shots.length, picked: !!zone.pick });
      }
      continue;
    }
    if (!place.precise || level < 7) {
      entries.push({ id: place.id, coords: place.pin, places: [place], cover: place.cover, count: place.count });
      continue;
    }
    const bins = new Map();
    for (const shot of place.shots) {
      const [lon, lat] = shot.coords;
      const x = Math.floor((lon + 180) / 360 * scale);
      const y = Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) * .5 * scale);
      const key = x + ':' + y;
      let bin = bins.get(key);
      if (!bin) {
        bin = { id: place.id + ':' + key, places: [place], shots: [], count: 0 };
        bins.set(key, bin);
        entries.push(bin);
      }
      bin.shots.push(shot);
      bin.count++;
      if (!bin.cover || selected === shot || (bin.cover !== selected &&
          (shot === place.cover || (shot.zoneCover && !bin.picked && bin.cover !== place.cover)))) {
        bin.cover = shot;
        bin.coords = shot.coords;
        bin.picked = !!shot.zoneCover;
      }
    }
  }
  return entries;
}

// Share the room between neighbouring countries before placing the small pins.
function separateCovers(points, size) {
  const covers = points.filter(p => p.cover && !p.minor).sort((a, b) => a.x - b.x);
  for (let i = 1; i < covers.length; i++) {
    const left = covers[i - 1];
    const right = covers[i];
    if (Math.abs(right.y - left.y) >= size + 10) continue;
    const shift = (size + 7 - (right.x - left.x)) / 2;
    if (shift <= 0 || left.tail) continue;
    left.x -= shift;
    right.x += shift;
    left.tail = shift;
    right.tail = -shift;
  }
}

export function overlaps(point, other) {
  return Math.abs(point.x - other.x) < (point.dx + other.dx) / 2 &&
    Math.abs(point.middle - other.middle) < (point.dy + other.dy) / 2;
}

// A flag can sit above or below its anchor. On a phone, merging e.g. Singapore
// into Vietnam would change the country count and the destination of the tap.
function placeCountry(point, visible, width, height) {
  const anchor = point.x + (point.tail || 0);
  const min = point.dx / 2;
  const xs = [point.x, min, width - min];
  for (const other of visible) {
    const gap = (point.dx + other.dx) / 2 + 1;
    xs.push(other.x - gap, other.x + gap);
  }
  let best = Infinity;
  let position;
  for (const below of [false, true]) {
    const middle = point.y + (below ? 1 : -1) * point.dy / 2;
    if (middle < 0 || middle > height) continue;
    for (const x of xs) {
      const cost = Math.abs(point.x - x) + (below ? 12 : 0);
      if (x < min || x > width - min || cost >= best) continue;
      if (visible.some(other => overlaps({ x, middle, dx: point.dx, dy: point.dy }, other))) continue;
      best = cost;
      position = { x, middle, below, tail: anchor - x };
    }
  }
  if (position) Object.assign(point, position);
}

export function photoPins(map, container, openGroup) {
  const countryPins = () => countries.filter(region => total(region.places)).map(region => ({
    id: region.code, coords: center(region.places), places: region.places, cover: region.coverShot,
    minor: !region.visits.length, count: total(region.places)
  }));
  let overview = countryPins();
  const nodes = new Map();
  let selected = '';
  let shot;
  let cachedLevel;
  let local;

  function update() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    const level = Math.floor(map.getZoom());
    const far = 512 * 2 ** map.getZoom() < 6 * Math.min(width, height);
    if (!far && level !== cachedLevel) {
      local = localEntries(level, shot);
      cachedLevel = level;
    }
    const scope = !far && countries.find(country => country.code === selected);
    const city = !far && places.find(p => p.id === selected);
    const small = width <= 760 || height <= 540;
    const size = height <= 540 ? 54 : small ? 62 : 78;
    const groups = [];
    const bounds = level >= 7 ? map.getBounds() : null;
    const margin = 100 / 2 ** level;
    for (const entry of far ? overview : local) {
      if (scope && entry.places[0].country.code !== scope.code) continue;
      if (city && entry.places[0] !== city) continue;
      const [lon, lat] = entry.coords;
      if (bounds && (lat < bounds.getSouth() - margin || lat > bounds.getNorth() + margin ||
          lon < bounds.getWest() - margin || lon > bounds.getEast() + margin)) continue;
      const coords = maplibregl.LngLat.convert(entry.coords);
      if (map.transform.isLocationOccluded(coords)) continue;
      const { x, y } = map.project(coords);
      const edge = far ? 0 : size;
      if (x < -edge || x > width + edge || y < -edge || y > height + edge) continue;
      const current = shot ? entry.cover === shot : entry.id === selected ||
        (entry.places[0].id === selected && entry.cover === entry.places[0].cover);
      groups.push({ ...entry, x, y, current });
    }
    if (far) separateCovers(groups, size);
    groups.sort((a, b) => Number(b.current) - Number(a.current) || Number(!!b.picked) - Number(!!a.picked)
      || Number(!!a.minor) - Number(!!b.minor) || Number(!!b.cover) - Number(!!a.cover) || b.count - a.count);
    const visible = new Map();
    for (const point of groups) {
      const compact = small && far && !point.cover && groups.some(p => p.cover
        && Math.abs(p.x - point.x) < size && point.y > p.y && point.y - p.y < 44);
      const side = point.minor ? (small ? 40 : 48) : size;
      const dx = point.cover ? side + 6 : (small ? 56 : 64);
      const dy = point.cover ? side + 10 : compact ? 34 : small ? 45 : 52;
      Object.assign(point, { dx, dy, compact, side, middle: point.y - dy / 2 });
      if (far) placeCountry(point, [...visible.values()], width, height);
      let near;
      for (const other of visible.values()) if (overlaps(point, other)) {
        near = other;
        break;
      }
      if (near) {
        near.count += point.count;
        near.parts.push(point);
      } else {
        visible.set(point.id, { ...point, parts: [point] });
      }
    }
    for (const [id, button] of nodes) {
      if (!visible.has(id)) {
        button.remove();
        nodes.delete(id);
      }
    }
    for (const [id, group] of visible) {
      let pin = nodes.get(id);
      if (!pin) {
        pin = document.createElement('button');
        pin.className = 'pin' + (group.cover ? ' photo' : '') + (group.minor ? ' minor' : '');
        const face = document.createElement(group.cover ? 'img' : 'span');
        if (group.cover) {
          face.alt = '';
          face.decoding = 'async';
          face.draggable = false;
        } else {
          face.className = 'label';
        }
        const amount = document.createElement('span');
        amount.className = 'amount';
        pin.append(face, amount);
        pin.onclick = () => {
          const { parts, locations } = pin.group;
          const shots = parts.some(p => p.shots)
            ? parts.flatMap(p => p.shots ?? p.places.flatMap(place => place.shots)) : null;
          openGroup(locations, shots?.length < total(locations) ? shots : null);
        };
        container.append(pin);
        nodes.set(id, pin);
      }
      group.locations = [...new Set(group.parts.flatMap(p => p.places))];
      const single = group.locations.length === 1;
      const regions = [...new Set(group.locations.map(place => place.country.name))];
      const label = far ? regions.join(' · ') : single ? group.locations[0].name
        : t(`${group.locations[0].name} 외 ${group.locations.length - 1}곳`, `${group.locations[0].name} + ${group.locations.length - 1}`);
      const caption = label + ' · ' + items(group.count);
      if (pin.title !== caption) {
        pin.title = caption;
        pin.setAttribute('aria-label', caption);
        pin.lastElementChild.textContent = number(group.count);
      }
      if (group.cover) {
        if (pin.firstElementChild.src !== group.cover.photo.thumb) pin.firstElementChild.src = group.cover.photo.thumb;
        pin.style.setProperty('--pin', group.side + 'px');
      } else {
        const tag = group.compact ? '' : far && regions.length === 1 ? group.locations[0].country.code
          : single ? '' : t(`${group.locations.length}곳`, `${group.locations.length} areas`);
        if (pin.firstElementChild.textContent !== tag) pin.firstElementChild.textContent = tag;
      }
      if (group.current) pin.setAttribute('aria-current', 'location');
      else pin.removeAttribute('aria-current');
      pin.group = group;
      pin.classList.toggle('below', Boolean(group.below));
      const max = (group.cover ? group.side : 42) / 2 - 9;
      const tail = Math.max(-max, Math.min(max, group.tail || 0));
      pin.style.setProperty('--tail', tail + 'px');
      pin.style.setProperty('--tip', ((group.tail || 0) - tail) + 'px');
      pin.style.left = Math.round(group.x) + 'px';
      pin.style.top = Math.round(group.y) + 'px';
    }
  }

  map.on('move', update);
  map.on('resize', update);
  addEventListener('travelcoverschange', () => {
    overview = countryPins();
    cachedLevel = null;
    update();
  });
  update();
  return (id, selectedShot) => {
    selected = id;
    if (shot !== selectedShot) cachedLevel = null;
    shot = selectedShot;
    update();
  };
}
