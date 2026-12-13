/* news.js — entries for the "News & Updates" list in the welcome panel
 *
 * Each entry:
 *   key     unique id, never reuse one (it tracks "seen" state and the date)
 *   title   short headline
 *   body    html description
 *   date    optional 'YYYY-MM-DD' override. Leave it out normally: the date is
 *           filled in automatically at deploy time (tools/gen_news_dates.sh)
 *           with the day the entry first landed on main.
 *   expires optional number of days the entry stays listed (default below)
 *
 * Entries show newest first. An entry with no date yet (local dev, before
 * it is deployed) is shown with today's date and never expires.
 */

export const DEFAULT_EXPIRE_DAYS = 60;

export const NEWS = [
  // workspace: docking -> stacking -> saving the arrangement
  {
    key: 'dock-system',
    title: 'Dockable Panels',
    body: 'Drag a panel by its header to dock it to the left or right side, or drop it anywhere to float it. Floating panels snap into line with each other and the screen edges.',
  },
  {
    key: 'panel-stacks',
    title: 'Panel Stacks',
    body: 'Floating panels snap together into stacks that move as one. Drag a panel away to break it off.',
  },
  {
    key: 'layouts',
    title: 'Save & Switch Layouts',
    body: 'Your panel layout is now remembered between visits. Save arrangements in the new <b>Layout Panel</b>, share them by exporting and importing, or start from a preset.',
  },
  // getting started
  {
    key: 'welcome-refresh',
    title: 'New Welcome Panel',
    body: 'Quick links to take a tour, connect a device or browse community modes, plus dated news that clears out as it gets old.',
  },
  {
    key: 'guided-tours',
    title: 'Guided Tours',
    body: 'Step-by-step tours for making a mode, editing your device\'s modes and Chromalinking a Duo. Start one from <b>Take a tour</b>.',
  },
  // editor tools
  {
    key: 'color-picker-refresh',
    title: 'Refreshed Color Picker',
    body: 'A cleaner layout and a row of your recently picked colors.',
  },
  {
    key: 'led-list-preview',
    title: 'LED List Previews',
    body: 'The LED list under the device picture is improved to now show each LED\'s pattern and colorset.',
  },
];

/* ── Archived entries ─────────────────────────────────────────────────────
 * Older news, kept for reference but no longer shown. To bring one back,
 * move it into NEWS above (converting html -> title/body).
 *
 * { key: 'spark-modes-backup', html: '<strong>Spark Modes Backup</strong> — The firmware updates for the Spark will now offer to backup and restore your list of modes.' },
 * { key: 'copy-all-modes', html: '<strong>Copy All Modes</strong> — New context menu option on modes list to copy all modes to the clipboard. Pasting will fit as many as possible without erasing existing ones.' },
 * { key: 'chromadeck-profiles-update', html: '<strong>Chromadeck Profiles & Update Fixes</strong> — New profile selector in Chromadeck Device Controls. Chromadeck firmware updates can now back up and restore all modes.' },
 * { key: 'undo-redo', html: '<strong>Undo & Redo</strong> — Added full undo/redo support across the editor. <b>Ctrl+Z</b> to undo, <b>Ctrl+Y</b> or <b>Ctrl+Shift+Z</b> to redo. Also available from the canvas right-click menu.' },
 * { key: 'vortex-community-overhaul', html: '<strong>Vortex Community Overhaul</strong> — The entirety of Vortex Community has been overhauled and almost every UI has been rewritten or improved.' },
 * { key: 'led-selection-refresh', html: '<strong>Led Select Refresh</strong> — The Led Selection Panel has been refreshed and uses new assets for the device previews' },
 * { key: 'community-browser', html: '<strong>Community Browser Redesign</strong> — The Community Browser panel has been redesigned and includes Patterns and Modes now, still a work in progress.' },
 * { key: 'share-mode-inline', html: '<strong>Share Modes Inline</strong> — Share modes in an overlay panel directly on lightshow.lol without leaving to another tab' },
 * { key: 'vortex-community-migration', html: '<strong>Vortex Community Moved</strong> — The community website vortex.community has been moved to the new home: lightshow.lol/community' },
 * { key: 'welcome-panel', html: '<strong>Improved Welcome Panel</strong> — This panel now tracks which updates you\'ve seen. Click entries to mark them as read. View it again next time to see new updates.' },
 * { key: 'context-menus', html: '<strong>Right-click Context Menus</strong> — Right-click anywhere (canvas, panel, color swatch) for instant copy, paste, share, help, and more.' },
 * { key: 'copy-paste', html: '<strong>Smarter Copy & Paste</strong> — Copy modes, colorsets, or patterns. Paste auto-detects whatever is on your clipboard.' },
 * { key: 'wiki-help', html: '<strong>Inline Wiki Help</strong> — Right-click any panel and select <b>Help</b> to open its wiki page right inside the editor as an overlay popup. No tab-switching!' },
 * { key: 'ios-support', html: '<strong>iOS Mobile Support</strong> — iOS users can now connect to devices using a WebBluetooth-enabled browser from the App Store, like Bluefy.' },
 * { key: 'firefox-ui', html: '<strong>Firefox Support & UI Fixes</strong> — Numerous UI bug fixes across the editor. Firefox now supports WebSerial for device connectivity, and major Firefox-specific bugs have been resolved.' },
 * { key: 'wiki-updates', html: '<strong>Wiki Updates</strong> — Several new wiki pages have been added, many existing pages have been improved and refactored, and all broken links have been cleaned up and fixed.' },
 * { key: 'colorset-controls', html: '<strong>Improved Colorset Generator</strong> — Revamped randomization controls: slider + number for color count, style dropdown, and a brightness slider. Old quick-preset buttons removed in favor of a cleaner layout.' },
 */
