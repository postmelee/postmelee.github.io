(() => {
  const root = document.documentElement;
  const media = matchMedia('(prefers-color-scheme: dark)');
  const key = 'taegyu-blog-color';
  try {
    const stored = localStorage.getItem(key);
    if (stored === 'dark' || stored === 'light') root.dataset.theme = stored;
  } catch {}
  addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('[data-theme-control]');
    const dark = () => root.dataset.theme ? root.dataset.theme === 'dark' : media.matches;
    const refresh = () => button.setAttribute('aria-checked', String(dark()));
    refresh();
    button.hidden = false;
    media.addEventListener('change', refresh);
    button.addEventListener('click', () => {
      root.dataset.theme = dark() ? 'light' : 'dark';
      try { localStorage.setItem(key, root.dataset.theme); } catch {}
      refresh();
    });
  });
})();

// Theme shortcut and feed copy stay within this static site.
addEventListener('DOMContentLoaded', () => {
  const control = document.querySelector('[data-theme-control]');
  addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey ||
        event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key.toLowerCase() === 'd') control.click();
  });
  const copy = document.querySelector('[data-copy-feed]');
  if (!copy) return;
  const input = document.getElementById('rss-address');
  const status = document.getElementById('feed-result');
  const ko = document.documentElement.lang === 'ko';
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      status.textContent = ko ? 'RSS 주소를 복사했습니다.' : 'RSS address copied.';
    } catch {
      input.focus();
      input.select();
      status.textContent = ko ? '선택된 주소를 복사해 주세요.' : 'Copy the selected address.';
    }
  });
});
