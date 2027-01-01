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

export function overlaps(point, other) {
  return Math.abs(point.x - other.x) < (point.dx + other.dx) / 2 &&
    Math.abs(point.middle - other.middle) < (point.dy + other.dy) / 2;
}

// Only shift within the photo. Its tip stays directly over the anchor.
function placeCountry(point, visible, width, height) {
  const limit = Math.min(12, point.side / 2 - 10);
  const left = Math.max(point.dx / 2, point.x - limit);
  const right = Math.min(width - point.dx / 2, point.x + limit);
  if (left > right) return;
  for (const below of [false, true]) {
    const middle = point.y + (below ? 1 : -1) * point.dy / 2;
    if (middle < point.dy / 2 || middle > height - point.dy / 2) continue;
    const targets = [Math.max(left, Math.min(right, point.x)), left, right];
    for (const x of targets) {
      if (visible.some(other => overlaps({ ...point, x, middle }, other))) continue;
      Object.assign(point, { x, middle, below, tail: point.x - x });
      return;
    }
  }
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
  // Keep recent levels for trackpad reversals. Country and city views
  // below z7 use the same entries regardless of zoom.
  const levels = new Map();
  function entriesAt(level) {
    const key = level < 7 ? 0 : level;
    if (!levels.has(key)) {
      if (levels.size >= 5) levels.delete(levels.keys().next().value);
      levels.set(key, localEntries(key, shot));
    }
    return levels.get(key);
  }

  function update() {
    const { width, height } = map.transform;
    if (!width || !height) return;
    const level = Math.floor(map.getZoom());
    const far = 512 * 2 ** map.getZoom() < 6 * Math.min(width, height);
    const entries = far ? overview : entriesAt(level);
    const scope = !far && countries.find(country => country.code === selected);
    const city = !far && places.find(p => p.id === selected);
    const small = width <= 760 || height <= 540;
    const size = small ? 54 : 78;
    const groups = [];
    const bounds = level >= 7 ? map.getBounds() : null;
    const margin = 100 / 2 ** level;
    const south = bounds && bounds.getSouth() - margin, north = bounds && bounds.getNorth() + margin;
    const west = bounds && bounds.getWest() - margin, east = bounds && bounds.getEast() + margin;
    for (const entry of entries) {
      if (scope && entry.places[0].country.code !== scope.code) continue;
      if (city && entry.places[0] !== city) continue;
      const [lon, lat] = entry.coords;
      if (bounds && (lat < south || lat > north || lon < west || lon > east)) continue;
      const coords = entry.lngLat ??= maplibregl.LngLat.convert(entry.coords);
      if (map.transform.isLocationOccluded(coords)) continue;
      const { x, y } = map.project(coords);
      const edge = far ? 0 : size;
      if (x < -edge || x > width + edge || y < -edge || y > height + edge) continue;
      const current = shot ? entry.cover === shot : entry.id === selected ||
        (entry.places[0].id === selected && entry.cover === entry.places[0].cover);
      groups.push({ id: entry.id, coords: entry.coords, count: entry.count, places: entry.places,
        cover: entry.cover, shots: entry.shots, minor: entry.minor, picked: entry.picked, x, y, current });
    }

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
          if (pin.group.countries && parts.length > 1) {
            map.easeTo({ center: parts[0].coords, zoom: map.getZoom() + 1.3,
              duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 430});
            return;
          }
          const shots = parts.some(p => p.shots)
            ? parts.flatMap(p => p.shots ?? p.places.flatMap(place => place.shots)) : null;
          if (shots && pin.group.cover?.featured) {
            const index = shots.indexOf(pin.group.cover);
            if (index > 0) shots.unshift(...shots.splice(index, 1));
          }
          openGroup(locations, shots?.length < total(locations) ? shots : null);
        };
        container.append(pin);
        nodes.set(id, pin);
      }
      const prev = pin.group;
      group.countries = far;
      group.locations = group.parts.length === 1 ? group.places : [...new Set(group.parts.flatMap(p => p.places))];
      // A merged city pin can span several bins. Keep its chosen cover
      // visible only while that photo belongs to this group.
      if (group.locations.length === 1 && !group.current) {
        const cover = group.locations[0].cover;
        if (cover?.featured && group.parts.some(part => part.shots?.includes(cover))) group.cover = cover;
      }
      const changed = !prev || group.count !== prev.count || group.compact !== prev.compact ||
        group.locations.length !== prev.locations.length || group.locations.some((place, i) => prev.locations[i] !== place);
      if (changed) {
        const first = group.locations[0], n = group.locations.length;
        const regions = far ? [...new Set(group.locations.map(place => place.country.name))] : [];
        const label = far ? regions.join(' · ') : n === 1 ? first.name
          : t(`${first.name} 외 ${n - 1}곳`, `${first.name} + ${n - 1}`);
        pin.title = label + ' · ' + items(group.count);
        pin.setAttribute('aria-label', pin.title);
        pin.lastElementChild.textContent = number(group.count);
        if (!group.cover) {
          pin.firstElementChild.textContent = group.compact ? '' : far && regions.length === 1 ? first.country.code
            : n === 1 ? '' : t(`${n}곳`, `${n} areas`);
        }
      }
      if (group.cover) {
        if (prev?.cover !== group.cover) pin.firstElementChild.src = group.cover.photo.thumb;
        if (prev?.side !== group.side) pin.style.setProperty('--pin', group.side + 'px');
      }
      if (prev?.current !== group.current) {
        if (group.current) pin.setAttribute('aria-current', 'location');
        else pin.removeAttribute('aria-current');
      }
      if (prev?.below !== group.below) pin.classList.toggle('below', Boolean(group.below));
      if (prev?.tail !== group.tail) pin.style.setProperty('--tail', (group.tail || 0) + 'px');
      pin.group = group;
      // Translate relative to the pin's anchor without laying out every sibling.
      pin.style.translate = Math.round(group.x) + 'px ' + Math.round(group.y) + 'px';
    }
  }

  map.on('move', update);
  map.on('resize', update);
  addEventListener('travelcoverschange', () => {
    overview = countryPins();
    levels.clear();
    update();
  });
  update();
  return (id, selectedShot) => {
    selected = id;
    if (shot !== selectedShot) levels.clear();
    shot = selectedShot;
    update();
  };
}
