(() => {
  const frame = document.getElementById('gmap-frame');
  const current = document.getElementById('gmap-current');
  const openLink = document.getElementById('gmap-open');
  const detailTitle = document.getElementById('scrap-detail-title');
  const detailDesc = document.getElementById('scrap-detail-desc');
  const detailMeta = document.getElementById('scrap-detail-meta');
  const chips = Array.from(document.querySelectorAll('.scrap-chip'));
  const triggers = Array.from(document.querySelectorAll('.spot-map-btn, .scrap-chip'));
  const filters = Array.from(document.querySelectorAll('.spot-filter'));
  const chipItems = Array.from(document.querySelectorAll('.scrap-chip-item'));

  const chipByQuery = new Map(chips.map(c => [c.dataset.query, c]));

  function selectSpot(btn, shouldScroll) {
    const query = btn.dataset.query;
    const label = btn.dataset.label;
    const zoom = btn.dataset.zoom || '16';
    if (!query || !frame) return;

    const encoded = encodeURIComponent(query);
    frame.src = `https://maps.google.com/maps?q=${encoded}&t=&z=${zoom}&ie=UTF8&iwloc=&output=embed`;
    if (current) current.textContent = label;
    if (openLink) openLink.href = `https://www.google.com/maps/search/?api=1&query=${encoded}`;

    const source = chipByQuery.get(query) || btn;
    if (detailTitle) detailTitle.textContent = source.dataset.label || label;
    if (detailDesc) detailDesc.textContent = source.dataset.desc || '';
    if (detailMeta) detailMeta.textContent = source.dataset.meta || '';

    triggers.forEach(t => {
      if (t.dataset.query === query) {
        t.setAttribute('aria-current', 'true');
      } else {
        t.removeAttribute('aria-current');
      }
    });

    if (shouldScroll) {
      const shell = document.getElementById('map-section');
      if (shell) shell.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  triggers.forEach(btn => {
    const isInline = btn.classList.contains('spot-map-btn');
    btn.addEventListener('click', () => selectSpot(btn, isInline));
  });

  filters.forEach(filter => {
    filter.addEventListener('click', () => {
      const category = filter.dataset.category;
      filters.forEach(f => f.setAttribute('aria-pressed', String(f === filter)));
      chipItems.forEach(item => {
        const match = category === 'all' || item.dataset.category === category;
        item.hidden = !match;
      });
    });
  });
})();
