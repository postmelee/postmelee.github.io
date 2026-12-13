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
    const syncXEmbeds = () => {
      const targetTheme = dark() ? 'dark' : 'light';
      for (const tw of document.querySelectorAll('blockquote.twitter-tweet')) {
        tw.dataset.theme = targetTheme;
      }
      for (const frame of document.querySelectorAll('.embed-x iframe')) {
        try {
          const u = new URL(frame.src);
          if (u.searchParams.get('theme') && u.searchParams.get('theme') !== targetTheme) {
            u.searchParams.set('theme', targetTheme);
            frame.src = u.toString();
          }
        } catch {}
      }
    };
    syncXEmbeds();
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
    media.addEventListener('change', () => { refresh(); syncGiscus(); syncXEmbeds(); });
    button.addEventListener('click', () => {
      root.dataset.theme = dark() ? 'light' : 'dark';
      try { localStorage.setItem(key, root.dataset.theme); } catch {}
      refresh();
      syncGiscus();
      syncXEmbeds();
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

  // Auto-UTM share bar on post pages.
  const article = document.querySelector('body.post-layout article');
  if (article) {
    const ko = document.documentElement.lang === 'ko';
    const title = document.querySelector('.page-heading h1')?.textContent?.trim() || document.title;
    const origin = (location.hostname === '127.0.0.1' || location.hostname === 'localhost')
      ? 'https://postmelee.github.io'
      : location.origin;
    const canonical = `${origin}${location.pathname}`;
    const slug = (location.pathname.match(/\/(?:writing|music)\/([^/]+)/)?.[1]) || 'blog';
    const withUtm = (source, medium = 'social') => {
      const u = new URL(canonical);
      u.searchParams.set('utm_source', source);
      u.searchParams.set('utm_medium', medium);
      u.searchParams.set('utm_campaign', slug);
      return u.toString();
    };
    const trackShare = (channel) => {
      try { window.umami?.track?.('share', { channel, post: slug }); } catch {}
    };

    const bar = document.createElement('div');
    bar.className = 'wrap post-share';
    bar.setAttribute('aria-label', ko ? '글 공유하기' : 'Share this post');

    const label = document.createElement('span');
    label.className = 'eyebrow';
    label.textContent = ko ? '공유' : 'Share';
    bar.appendChild(label);

    const channels = [
      {
        id: 'x',
        name: 'X',
        href: `https://x.com/intent/post?text=${encodeURIComponent(title)}&url=${encodeURIComponent(withUtm('x'))}`,
      },
      {
        id: 'linkedin',
        name: 'LinkedIn',
        href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(withUtm('linkedin'))}`,
      },
      {
        id: 'threads',
        name: 'Threads',
        href: `https://www.threads.net/intent/post?text=${encodeURIComponent(`${title}\n${withUtm('threads')}`)}`,
      },
    ];

    for (const ch of channels) {
      const a = document.createElement('a');
      a.className = 'share-btn';
      a.href = ch.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = ch.name;
      a.addEventListener('click', () => trackShare(ch.id));
      bar.appendChild(a);
    }

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'share-btn';
    copyBtn.textContent = ko ? '링크 복사' : 'Copy link';
    const status = document.createElement('span');
    status.className = 'share-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    copyBtn.addEventListener('click', async () => {
      const url = withUtm('copy', 'share');
      trackShare('copy');
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = ko ? '복사됨' : 'Copied';
      } catch {
        prompt(ko ? '아래 링크를 복사해 주세요:' : 'Copy this link:', url);
      }
      setTimeout(() => { status.textContent = ''; }, 2500);
    });

    bar.appendChild(copyBtn);
    bar.appendChild(status);
    article.insertAdjacentElement('afterend', bar);
  }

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
