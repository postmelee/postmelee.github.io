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

  // Auto-UTM share bar, top language switch, and full-screen photo lightbox on post pages.
  const article = document.querySelector('body.post-layout article');
  if (article) {
    const ko = document.documentElement.lang === 'ko';
    const meta = document.querySelector('.page-heading .meta');
    const altLang = document.querySelector('.foot-language a[rel="alternate"]');
    if (meta && altLang && !meta.querySelector('[data-meta-lang]')) {
      const langLink = document.createElement('a');
      langLink.href = altLang.getAttribute('href');
      if (altLang.hasAttribute('hreflang')) langLink.hreflang = altLang.getAttribute('hreflang');
      if (altLang.hasAttribute('lang')) langLink.lang = altLang.getAttribute('lang');
      langLink.rel = 'alternate';
      langLink.dataset.metaLang = '';
      langLink.textContent = altLang.textContent.trim();
      meta.append(' · ', langLink);
    }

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

    // Unified full-screen image viewer across all post articles.
    const imgPattern = /\.(?:jpe?g|png|webp|avif|gif)(?:[?#].*)?$/i;
    const zoomHintKo = /\s*(?:사진을\s*)?누르면\s*(?:크게|확대해서)\s*볼\s*수\s*있습니다\.?/g;
    const zoomHintEn = /\s*Click(?:\s+(?:the\s+)?(?:image|photo|photos))?\s+to\s+(?:enlarge|view[^.]*)\.?/gi;
    const items = [];
    for (const thumb of article.querySelectorAll('img')) {
      if (thumb.closest('[data-no-zoom]')) continue;
      const link = thumb.closest('a');
      let trigger = thumb;
      let src = thumb.getAttribute('src') || '';
      let globe = thumb.dataset.globe || '';
      if (link) {
        const href = link.getAttribute('href') || '';
        if (!link.classList.contains('photo-zoom') && !imgPattern.test(href)) continue;
        link.classList.add('photo-zoom');
        trigger = link;
        src = href;
        globe = link.dataset.globe || globe;
      } else {
        thumb.classList.add('img-zoomable');
        if (!thumb.hasAttribute('tabindex')) thumb.tabIndex = 0;
        if (!thumb.hasAttribute('role')) thumb.setAttribute('role', 'button');
      }
      if (!src) continue;
      const fig = thumb.closest('figure');
      let cap = fig?.querySelector('figcaption')?.textContent?.replace(/\s+/g, ' ').trim() || '';
      cap = cap.replace(zoomHintKo, '').replace(zoomHintEn, '').trim();
      const rawAlt = (thumb.getAttribute('alt') || '').trim();
      const cleanAlt = (rawAlt && rawAlt.toLowerCase() !== 'image' && !/^(?:스크린샷|screenshot)/i.test(rawAlt)) ? rawAlt : '';
      items.push({ trigger, src, alt: cleanAlt || cap, caption: cap || cleanAlt, globe });
    }

    if (items.length && !document.getElementById('photo-viewer')) {
      const dialog = document.createElement('dialog');
      dialog.id = 'photo-viewer';
      dialog.setAttribute('aria-labelledby', 'pv-caption');
      dialog.innerHTML = `
        <button type="button" class="pv-glass pv-icon" id="pv-close" aria-label="${ko ? '닫기' : 'Close'}">
          <svg viewBox="0 0 24 24" aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="m6 6 12 12M18 6 6 18"/></svg>
        </button>
        <button type="button" class="pv-glass pv-icon" id="pv-prev" aria-label="${ko ? '이전 사진' : 'Previous photo'}">
          <svg viewBox="0 0 24 24" aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="m15 5-7 7 7 7"/></svg>
        </button>
        <figure>
          <img id="pv-image" alt="">
          <figcaption>
            <span id="pv-meta"><span id="pv-caption"></span><span id="pv-count"></span></span>
            <a id="pv-globe" class="pv-glass" href="#" hidden>
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><circle cx="12" cy="12" r="9.4"/><ellipse cx="12" cy="12" rx="4.3" ry="9.4"/><path d="M3 12h18M4.5 6.5q7.5 3 15 0M4.5 17.5q7.5-3 15 0"/></svg><span>${ko ? '3D 지도에서 보기\u00a0→' : 'View on 3D globe\u00a0→'}</span>
            </a>
          </figcaption>
        </figure>
        <button type="button" class="pv-glass pv-icon" id="pv-next" aria-label="${ko ? '다음 사진' : 'Next photo'}">
          <svg viewBox="0 0 24 24" aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="m9 5 7 7-7 7"/></svg>
        </button>`;
      document.body.appendChild(dialog);

      const img = dialog.querySelector('#pv-image');
      const caption = dialog.querySelector('#pv-caption');
      const count = dialog.querySelector('#pv-count');
      const globe = dialog.querySelector('#pv-globe');
      const closeBtn = dialog.querySelector('#pv-close');
      const prevBtn = dialog.querySelector('#pv-prev');
      const nextBtn = dialog.querySelector('#pv-next');
      const single = items.length <= 1;
      prevBtn.hidden = single;
      nextBtn.hidden = single;
      count.hidden = single;

      let active = 0;
      let opener = null;
      const show = (index) => {
        active = (index + items.length) % items.length;
        const item = items[active];
        img.src = item.src;
        img.alt = item.alt;
        caption.textContent = item.caption;
        if (!single) count.textContent = `${active + 1} / ${items.length}`;
        if (item.globe) {
          globe.href = item.globe;
          globe.hidden = false;
        } else {
          globe.hidden = true;
        }
      };

      const openAt = (idx, trigger) => {
        opener = trigger;
        show(idx);
        if (!dialog.open) dialog.showModal();
      };

      items.forEach((item, idx) => {
        item.trigger.addEventListener('click', (event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
          event.preventDefault();
          openAt(idx, item.trigger);
        });
        if (item.trigger.tagName === 'IMG') {
          item.trigger.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              openAt(idx, item.trigger);
            }
          });
        }
      });

      closeBtn.addEventListener('click', () => dialog.close());
      prevBtn.addEventListener('click', () => show(active - 1));
      nextBtn.addEventListener('click', () => show(active + 1));
      dialog.addEventListener('close', () => { opener?.focus({ preventScroll: true }); });
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog || event.target === dialog.querySelector('figure')) dialog.close();
      });
      addEventListener('keydown', (event) => {
        if (!dialog.open || single) return;
        if (event.key === 'ArrowLeft') { event.preventDefault(); show(active - 1); }
        else if (event.key === 'ArrowRight') { event.preventDefault(); show(active + 1); }
      });
      let touchStart = null;
      dialog.addEventListener('touchstart', (event) => {
        touchStart = event.touches.length === 1 ? event.touches[0] : null;
      }, { passive: true });
      dialog.addEventListener('touchend', (event) => {
        if (!touchStart || single) return;
        const dx = event.changedTouches[0].clientX - touchStart.clientX;
        const dy = event.changedTouches[0].clientY - touchStart.clientY;
        if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) show(active + (dx < 0 ? 1 : -1));
        touchStart = null;
      }, { passive: true });
    }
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
