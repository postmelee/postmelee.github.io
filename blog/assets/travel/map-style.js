import { mapAreas } from './map-areas.js';

// Keep the globe usable without a tile connection. Detail is loaded only as needed.
export const highlightedCountries = [...new Set(mapAreas.map(area => area.iso))];
const file = path => new URL(path, import.meta.url).href;
const zoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
const hidden = { visibility: 'none' };
const label = ['coalesce', ['get', 'name:' + document.documentElement.lang], ['get', 'name:en'], ['get', 'name']];
const font = ['Noto Sans Regular'];

export function globeStyle() {
  return {
    version: 8,
    projection: { type: 'globe' },
    sky: {
      'sky-color': 'transparent', 'horizon-color': 'transparent', 'fog-color': 'transparent',
      'atmosphere-blend': zoom(1, 0.84, 3, 0.57, 5, 0)
    },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      earth: { type: 'raster', tileSize: 512, tiles: [file('earth.jpg')], maxzoom: 0 },
      sentinel: {
        type: 'raster', tileSize: 256, minzoom: 4, maxzoom: 13,
        tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg']
      }
    },
    layers: [
      { id: 'ocean', type: 'background', paint: { 'background-color': '#102033' } },
      { id: 'earth', type: 'raster', source: 'earth', paint: {
        'raster-brightness-min': 0.07, 'raster-saturation': -0.13, 'raster-fade-duration': 0
      } },
      { id: 'satellite', type: 'raster', source: 'sentinel', minzoom: 3.5 }
    ]
  };
}

// Crossfade parent polygons only where finer boundaries exist. A city
// without ward data stays visible until the common street-level fade.
export const fadeEnd = 15;
function countries(kind, from, to) {
  const codes = highlightedCountries.filter(code => (code === 'US') === (kind === 'state'));
  const layer = { source: 'countries', filter: ['in', 'iso', '', ...codes], maxzoom: to };
  return [
    { ...layer, id: 'visited-land-' + kind, type: 'fill',
      paint: { 'fill-color': '#29857d', 'fill-opacity': zoom(from, 1, to, 0) } },
    { ...layer, id: 'visited-coast-' + kind, type: 'line',
      paint: { 'line-color': '#8ce3d4', 'line-width': zoom(1, .85, 5, 1.5), 'line-opacity': zoom(from, .95, to, 0) } }
  ];
}

function areas(kind, from, to, opacity, until = 12, end = fadeEnd) {
  const filter = ['==', 'kind', kind === 'metro' ? 'city' : kind];
  const layer = { source: 'visited-areas', minzoom: from, maxzoom: end,
    filter: kind === 'city' || kind === 'metro'
      ? ['all', filter, [kind === 'city' ? '!has' : 'has', 'subdivided']] : filter };
  return [
    { ...layer, id: 'visited-' + kind, type: 'fill',
      paint: { 'fill-color': '#29988b', 'fill-opacity': zoom(from, 0, to, opacity, until, .48, end, 0) } },
    { ...layer, id: 'visited-outline-' + kind, type: 'line',
      paint: { 'line-color': '#8ce3d4', 'line-width': zoom(from, .9, 11, 1.6),
        'line-opacity': zoom(from, 0, to, .95, until, .72, end, 0) } }
  ];
}

const streetLayers = [
  { id: 'land', type: 'fill', source: 'countries', maxzoom: 5, paint: { 'fill-color': '#36485d' } },
  { id: 'ground', type: 'background', minzoom: 5, paint: { 'background-color': '#36485d' } },
  { id: 'borders', type: 'line', source: 'countries', maxzoom: 6, paint: { 'line-color': '#66788b', 'line-width': 0.7 } },
  { id: 'green', type: 'fill', 'source-layer': 'landcover', minzoom: 5,
    filter: ['in', 'class', 'wood', 'grass'], paint: { 'fill-color': '#294b49' } },
  ...countries('state', 3.25, 4.25),
  ...countries('city', 4.75, 5.75),
  ...areas('state', 3.25, 4.25, .82, 6, 8),
  ...areas('county', 6, 8, .65),
  ...areas('city', 4.75, 5.75, .82),
  ...areas('metro', 4.75, 5.75, .82, 8, 9.5),
  ...areas('ward', 8, 9.5, .64),
  { id: 'water', type: 'fill', 'source-layer': 'water', minzoom: 5, paint: { 'fill-color': '#152f49' } },
  { id: 'boundaries', type: 'line', 'source-layer': 'boundary', minzoom: 5,
    filter: ['<=', 'admin_level', 4], paint: { 'line-color': '#78899d', 'line-width': 0.8, 'line-dasharray': [4, 3] } },
  { id: 'buildings', type: 'fill', 'source-layer': 'building', minzoom: 13, paint: { 'fill-color': '#425367' } },
  { id: 'streets', type: 'line', 'source-layer': 'transportation', minzoom: 7,
    paint: { 'line-color': '#57687c', 'line-width': zoom(7, 0.35, 14, 2, 17, 5) } },
  { id: 'highways', type: 'line', 'source-layer': 'transportation', minzoom: 6,
    filter: ['in', 'class', 'motorway', 'trunk', 'primary'],
    paint: { 'line-color': '#788ba3', 'line-width': zoom(6, 0.45, 12, 2.5, 17, 8) } },
  { id: 'road-label', type: 'symbol', 'source-layer': 'transportation_name', minzoom: 12,
    layout: { 'symbol-placement': 'line', 'text-font': font, 'text-field': label, 'text-size': 12 },
    paint: { 'text-color': '#ecf2f6', 'text-halo-color': '#314253', 'text-halo-width': 1.5 } },
  { id: 'cities', type: 'symbol', 'source-layer': 'place', minzoom: 3,
    filter: ['match', ['get', 'class'], ['city', 'town', 'country', 'state', 'suburb'], true, false],
    layout: {
      'text-font': font, 'text-field': label, 'text-padding': 10,
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 50],
      'text-size': ['match', ['get', 'class'], 'country', 16, 'city', 14, 12]
    }, paint: { 'text-color': '#dae4e8', 'text-halo-color': '#253345', 'text-halo-width': 1.5 } }
];

export function setBasemap(map, view) {
  const satellite = view === 'satellite';
  if (!satellite && !map.getSource('countries')) {
    map.addSource('countries', { type: 'geojson', data: file('land.geojson'), maxzoom: 5 });
    map.addSource('visited-areas', { type: 'geojson', data: file('visited.geojson'), maxzoom: 13 });
    map.addSource('streets', { type: 'vector', url: 'https://tiles.openfreemap.org/planet' });
    for (const layer of streetLayers) {
      map.addLayer({
        ...(layer['source-layer'] ? { source: 'streets' } : {}),
        ...layer, layout: { ...layer.layout, ...hidden }
      }, map.getLayer('location-shadow') ? 'location-shadow' : undefined);
    }
  }
  for (const id of ['earth', 'satellite']) {
    map.setLayoutProperty(id, 'visibility', satellite ? 'visible' : 'none');
  }
  if (map.getSource('countries')) {
    for (const { id } of streetLayers) map.setLayoutProperty(id, 'visibility', satellite ? 'none' : 'visible');
  }
}
