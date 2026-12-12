/* WelcomePanel.js */
import Panel from './Panel.js';
import { wikiUrl } from './wiki-url.js';
import Tutorial from './Tutorial.js';
import { communityUrl } from './community-url.js';
import { NEWS, DEFAULT_EXPIRE_DAYS } from './news.js';
import NEWS_DATES from './news-dates.js';

// Rainbow for the dots under the title, same as the video tutorial title cards.
const WELCOME_DOT_COLORS = ['#ff3b3b', '#ff9a3c', '#ffe14a', '#3bff6e', '#3bb4ff', '#9b5cff', '#ff4fd8'];

const DAY_MS = 24 * 60 * 60 * 1000;

// FNV-1a 32-bit checksum of the whole news list. Because the welcome
// "seen" token is derived from the list contents itself, any change to the
// list (add / edit / reorder an entry) produces a new token, so returning
// users see the welcome panel again without anyone manually bumping a version.
// Uses the full list (not just unexpired entries) so an entry expiring on its
// own does not pop the panel back up.
function newsChecksum(news) {
  const str = news.map((n) => `${n.key}|${n.title}|${n.body}`).join('\n');
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ('00000000' + (h >>> 0).toString(16)).slice(-8);
}

// 'YYYY-MM-DD' -> local Date at midnight, or null
function parseDay(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}

// News that hasn't expired, newest first, each with a resolved date. Entries
// with no deploy date yet (local dev) show as today and never expire.
function activeNews() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return NEWS
    .map((n, i) => {
      const date = parseDay(n.date) || parseDay(NEWS_DATES[n.key]);
      return { ...n, order: i, dated: !!date, date: date || today };
    })
    .filter((n) => !n.dated || today - n.date < (n.expires ?? DEFAULT_EXPIRE_DAYS) * DAY_MS)
    .sort((a, b) => (b.date - a.date) || (a.order - b.order));
}

function isoDay(date) {
  const pad = (v) => String(v).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatDay(date) {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// storage token tied to the exact contents of the news list
const WELCOME_VERSION = 'showNewWelcome-' + newsChecksum(NEWS);

export default class WelcomePanel extends Panel {
  constructor(editor) {
    const seen = WelcomePanel.getSeen();

    let featuresHtml = '';
    for (const n of activeNews()) {
      const isSeen = seen.has(n.key);
      const badgeHtml = isSeen ? '' : '<span class="feature-badge pulse">NEW</span>';
      const seenClass = isSeen ? ' seen' : '';

      featuresHtml += `
        <div class="feature-box${seenClass}" data-key="${n.key}">
          <div class="feature-head">
            ${badgeHtml}
            <span class="feature-title">${n.title}</span>
            <time class="feature-date" datetime="${isoDay(n.date)}">${formatDay(n.date)}</time>
          </div>
          <div class="feature-body">${n.body}</div>
        </div>`;
    }
    if (!featuresHtml) {
      featuresHtml = '<div class="feature-empty">No recent news. Check back after the next update.</div>';
    }

    const isMobile = editor.detectMobile();
    const action = (key, icon, title, desc, tag = 'button', extra = '') => `
      <${tag} class="welcome-action" data-action="${key}" ${extra}>
        <span class="welcome-action-icon"><i class="${icon}"></i></span>
        <span class="welcome-action-text">
          <span class="welcome-action-title">${title}</span>
          <span class="welcome-action-desc">${desc}</span>
        </span>
        <i class="fa-solid fa-chevron-right welcome-action-chevron"></i>
      </${tag}>`;

    const content = `
      <div class="welcome-split">
        <div class="welcome-left">
          <div class="welcome-intro">
            <div class="welcome-heading">
              <h1 class="welcome-title">Welcome to lightshow.lol</h1>
              <div class="welcome-leds" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="--c:${WELCOME_DOT_COLORS[i % WELCOME_DOT_COLORS.length]};--i:${i}"></i>`).join('')}</div>
            </div>
            <p class="intro-text">Design modes for Vortex devices, preview them live, and send them to your device.</p>
          </div>

          <div class="welcome-start">
            <div class="welcome-section-title">Get started</div>
            ${action('tutorial', 'fa-solid fa-route', 'Take a tour', 'Step-by-step guides to making and saving modes')}
            ${action('connect', isMobile ? 'fa-brands fa-bluetooth-b' : 'fa-brands fa-usb', 'Connect a device',
              isMobile ? 'Pair over Bluetooth to edit its modes' : 'Plug in over USB to edit its modes')}
            ${action('community', 'fa-solid fa-globe', 'Browse community modes', 'Find and share modes on Vortex Community',
              'a', `href="${communityUrl('/community')}" target="_blank" rel="noopener"`)}
            ${isMobile ? '' : action('layout', 'fa-solid fa-table-columns', 'Explore the New Layouts', 'Returning user? Try the new layout feature to float, dock or stack the panels')}
            ${action('wiki', 'fa-solid fa-book-open', 'Read the guide', 'New here? Start with the getting-started wiki',
              'a', `href="${wikiUrl(isMobile ? '/lightshow-lol/getting-started-mobile.html' : '/lightshow-lol/getting-started.html')}" target="_blank" rel="noopener"`)}
          </div>

          <div class="welcome-unread">
            <span class="welcome-unread-dot"></span>
            <span class="welcome-unread-text"></span>
            <button class="welcome-mark-read">Mark all read</button>
          </div>

          <div class="welcome-footer">
            <button class="close-welcome-btn">Start creating</button>
            <label class="checkbox-container">
              <input type="checkbox" id="doNotShowAgain">
              <span>Don't show again until the next update</span>
            </label>
          </div>
        </div>
        <div class="welcome-right">
          <div class="features-container-title">
            News & Updates
            <div class="features-hint">Click an update to mark it as read</div>
          </div>
          <div class="feature-scroll">
            ${featuresHtml}
          </div>
        </div>
      </div>
    `;

    super(editor, 'welcomePanel', content, 'Welcome', { showCloseButton: true });

    this.welcomeToken = WELCOME_VERSION;
    this.editor = editor;
    // acts as a modal popup: the dock manager won't drag it
    this.fixedPosition = true;
    this.backdrop = null;
    this.onResize = () => this.position();
    this.onKeyDown = (e) => {
      if (e.key === 'Escape') this.hide();
    };
  }

  static getSeen() {
    try {
      const raw = localStorage.getItem('seenFeatures');
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  }

  static markSeen(key) {
    const seen = WelcomePanel.getSeen();
    seen.add(key);
    localStorage.setItem('seenFeatures', JSON.stringify([...seen]));
  }

  startAutoScroll() {
    this.stopAutoScroll();
    this.scrollInterval = setInterval(() => {
      if (this.scrollEl) this.scrollEl.scrollTop += 1;
    }, 80);
  }

  stopAutoScroll() {
    if (this.scrollInterval) {
      clearInterval(this.scrollInterval);
      this.scrollInterval = null;
    }
  }

  markBoxSeen(box) {
    WelcomePanel.markSeen(box.dataset.key);
    box.classList.add('seen');
    const badge = box.querySelector('.feature-badge');
    if (badge) badge.remove();
  }

  updateUnread() {
    const unread = this.panel.querySelectorAll('.feature-box:not(.seen)').length;
    const row = this.panel.querySelector('.welcome-unread');
    const text = row.querySelector('.welcome-unread-text');
    row.classList.toggle('caught-up', unread === 0);
    // the "click to mark read" hint only matters while something is unread
    this.panel.querySelector('.features-hint').hidden = unread === 0;
    text.textContent = unread === 0
      ? "You're all caught up"
      : `${unread} new update${unread === 1 ? '' : 's'}`;
  }

  /**
   * Close the welcome panel and bring another panel into view: expand it,
   * raise it if floating (or switch to its tab on mobile) and briefly
   * highlight it so the user can see where it is.
   */
  revealPanel(panel) {
    if (!panel) return;
    this.hide();
    if (this.editor.detectMobile()) {
      this.editor.setActiveTab(panel.panel.id);
      return;
    }
    if (panel.isCollapsed) panel.toggleCollapse();
    const dm = this.editor.dockManager;
    if (dm.panels.get(panel.panel.id)?.floating) {
      dm._bringFloatingToFront(panel.panel);
    } else {
      panel.panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    panel.panel.classList.remove('panel-attention');
    void panel.panel.offsetWidth; // restart the animation if re-triggered
    panel.panel.classList.add('panel-attention');
    setTimeout(() => panel.panel.classList.remove('panel-attention'), 1600);
  }

  initialize() {
    for (const box of this.panel.querySelectorAll('.feature-box:not(.seen)')) {
      box.addEventListener('click', () => {
        if (box.classList.contains('seen')) return;
        this.markBoxSeen(box);
        this.updateUnread();
      });
    }

    this.panel.querySelector('.welcome-mark-read').addEventListener('click', () => {
      for (const box of this.panel.querySelectorAll('.feature-box:not(.seen)')) this.markBoxSeen(box);
      this.updateUnread();
    });
    this.updateUnread();

    // Quick-start actions (the wiki and community entries are plain links)
    this.panel.querySelector('[data-action="tutorial"]').addEventListener('click', () => {
      this.hide();
      if (!this.editor.tutorial) this.editor.tutorial = new Tutorial(this.editor);
      this.editor.tutorial.start();
    });
    this.panel.querySelector('[data-action="connect"]').addEventListener('click', () => {
      this.hide();
      this.editor.devicePanel.connectDevice();
    });
    this.panel.querySelector('[data-action="layout"]')?.addEventListener('click', () => {
      this.revealPanel(this.editor.layoutPanel);
    });

    this.scrollEl = this.panel.querySelector('.feature-scroll');
    this.startAutoScroll();

    this.scrollEl.addEventListener('mouseenter', () => {
      this.stopAutoScroll();
      this.scrollEl.scrollTop = 0;
    });

    this.scrollEl.addEventListener('mouseleave', () => {
      this.startAutoScroll();
    });

    const closeBtn = this.panel.querySelector('.close-welcome-btn');
    closeBtn.addEventListener('click', () => this.hide());

    const doNotShowCheckbox = this.panel.querySelector('#doNotShowAgain');

    const stored = localStorage.getItem(this.welcomeToken);
    if (stored !== null) {
      doNotShowCheckbox.checked = stored === 'false';
    }

    doNotShowCheckbox.addEventListener('change', (event) => {
      localStorage.setItem(this.welcomeToken, (!event.target.checked).toString());
    });

    const showWelcome = localStorage.getItem(this.welcomeToken) !== 'false';
    if (showWelcome && !this.editor.detectMobile()) {
      this.show();
    } else if (!showWelcome) {
      this.hide();
    }

    if (this.editor.detectMobile()) {
      this.panel.querySelector('.checkbox-container').style.display = 'none';
    }
  }

  // The welcome panel never collapses: clicking its titlebar (which the dock
  // manager treats as a collapse toggle) would just blank the content while
  // the panel kept its size. Forcing "expanded" here covers header clicks,
  // layout restores and overflow auto-collapse alike.
  setCollapsed(collapsed, instant = false) {
    super.setCollapsed(false, instant);
  }

  show() {
    super.show();
    if (this.editor.detectMobile()) return;
    this.position();
    this.showBackdrop();
  }

  hide() {
    super.hide();
    this.hideBackdrop();
  }

  /** Place the panel centered horizontally and a bit above vertical center. */
  position() {
    const dm = this.editor.dockManager;
    const x = Math.max(10, (window.innerWidth - 1050) / 2);
    // float it once so it has its real size, then re-place it: its height
    // follows the content, so it isn't known upfront. 35% of the free space
    // goes above the panel.
    dm.floatPanel(this.id, x, 20);
    this.panel.style.width = '';
    const y = Math.max(20, (window.innerHeight - this.panel.offsetHeight) * 0.35);
    dm.floatPanel(this.id, x, y);
    this.panel.style.width = '';
    // above other panels and the dimmed backdrop, below context menus,
    // notifications and the wiki help popup
    this.panel.style.zIndex = '9600';
  }

  /**
   * Dim the editor behind the panel. Unlike other modals, clicking the dimmed
   * area does NOT close it: the welcome panel is dismissed deliberately.
   */
  showBackdrop() {
    if (!this.backdrop) {
      this.backdrop = document.createElement('div');
      this.backdrop.className = 'welcome-backdrop';
    }
    document.body.appendChild(this.backdrop);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('keydown', this.onKeyDown);
  }

  hideBackdrop() {
    this.backdrop?.remove();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('keydown', this.onKeyDown);
  }

  applyMobileLayout() {
    const tabContainer = document.querySelector('.mobile-panel-content');
    if (!tabContainer) return;

    tabContainer.appendChild(this.panel);

    this.panel.style.border = 'none';
    this.panel.style.backgroundColor = 'transparent';

    const viewportHeight = window.innerHeight;
    const rect = tabContainer.getBoundingClientRect();
    const availableHeight = viewportHeight - rect.top;

    this.panel.style.height = `${availableHeight}px`;

    this.contentContainer.style.flex = '1';
    this.contentContainer.style.display = 'flex';
    this.contentContainer.style.flexDirection = 'column';
    this.contentContainer.style.overflowY = 'auto';

    this.show();
  }
}
