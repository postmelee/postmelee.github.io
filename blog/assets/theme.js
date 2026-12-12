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
    const giscusTheme = () => {
      const mode = dark() ? 'dark' : 'light';
      return location.protocol === 'https:'
        ? `https://postmelee.github.io/blog/assets/giscus-${mode}.css`
        : `noborder_${mode}`;
    };
    const syncGiscus = () => {
      const frame = document.querySelector('iframe.giscus-frame');
      if (frame) {
        frame.contentWindow.postMessage(
          { giscus: { setConfig: { theme: giscusTheme() } } },
          'https://giscus.app'
        );
      }
    };
    media.addEventListener('change', () => { refresh(); syncGiscus(); });
    button.addEventListener('click', () => {
      root.dataset.theme = dark() ? 'light' : 'dark';
      try { localStorage.setItem(key, root.dataset.theme); } catch {}
      refresh();
      syncGiscus();
    });
    const comments = document.querySelector('[data-giscus-term]');
    if (comments) {
      const s = document.createElement('script');
      s.src = 'https://giscus.app/client.js';
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.dataset.repo = 'postmelee/postmelee.github.io';
      s.dataset.repoId = 'R_kgDOOgwHkA';
      s.dataset.category = 'Announcements';
      s.dataset.categoryId = 'DIC_kwDOOgwHkM4DNSI0';
      s.dataset.mapping = 'specific';
      s.dataset.term = comments.dataset.giscusTerm;
      s.dataset.strict = '1';
      s.dataset.reactionsEnabled = '1';
      s.dataset.emitMetadata = '0';
      s.dataset.inputPosition = 'top';
      s.dataset.theme = giscusTheme();
      s.dataset.lang = document.documentElement.lang === 'ko' ? 'ko' : 'en';
      s.dataset.loading = 'lazy';
      comments.appendChild(s);
    }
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
