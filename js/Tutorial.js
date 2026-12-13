/* Tutorial.js
 *
 * Guided tour of the editor panels. Each step brings its panel into view,
 * rings the control to use and shows a small card with what to do. Steps
 * move on by themselves once the user does the thing (picks a device,
 * clicks a mode, ...), and Next/Back always work too.
 */

const RING_PAD = 6;
const CARD_GAP = 14;
const AUTO_ADVANCE_MS = 700;

// the tours offered in the picker, in order
const TOURS = {
  make: {
    icon: 'fa-solid fa-wand-magic-sparkles',
    title: 'Make a Mode',
    desc: 'Design a mode from scratch. No device needed.',
  },
  device: {
    icon: 'fa-brands fa-usb',
    title: 'Edit a Device\'s Modes',
    desc: 'Connect a device, load its modes, edit them and save them back.',
  },
  chromalink: {
    icon: 'fa-solid fa-link',
    title: 'Chromalink a Duo',
    desc: 'Use a Chromadeck and the Chromalink to edit a Duo\'s modes.',
  },
};

// step text helper: each argument becomes its own short paragraph
// (falsy ones are skipped, so a sentence can be included conditionally)
const paras = (...ps) => ps.filter(Boolean).map((s) => `<p>${s}</p>`).join('');

export default class Tutorial {
  constructor(editor) {
    this.editor = editor;
    this.index = -1;
    this.active = false;
    this.flags = {};
    this._raf = null;
    this._advanceTimer = null;
    this._renderedKey = '';

    this._onClick = this._onClick.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onGestureDown = this._onGestureDown.bind(this);
    this._onGestureUp = this._onGestureUp.bind(this);
    this._onEvent = this._onEvent.bind(this);
    this._onKey = this._onKey.bind(this);
    this._tick = this._tick.bind(this);
  }

  // ── state helpers ──

  get isConnected() {
    const pull = document.getElementById('pullFromDeviceButton');
    return !!pull && !pull.disabled;
  }

  get hasDevice() {
    const d = this.editor.devicePanel.selectedDevice;
    return !!d && d !== 'None';
  }

  get numModes() {
    try { return this.editor.vortex.numModes(); } catch { return 0; }
  }

  _ledCount() {
    try { return (this.editor.ledSelectPanel.getSelectedLeds() || []).length; } catch { return 0; }
  }

  _mainLed() {
    try { return this.editor.ledSelectPanel.getMainSelectedLed(); } catch { return null; }
  }

  // the "this mode was made for a different device" prompt
  get convertOpen() {
    const m = document.getElementById('modal_conversion');
    return !!m && getComputedStyle(m).display !== 'none';
  }

  get pickerOpen() {
    const p = this.editor.colorPickerPanel;
    return !!p && p.isVisible;
  }

  // ── steps ──
  //
  // A step: { title, text, panel, target, require, requireHint, done,
  // clicks, events, optional }. title/text/target may be functions so they
  // can change while the step is open (e.g. once a device connects).

  // every tour opens with an intro card; the entry-level tour (Make a Mode)
  // also explains the panels that frame the editor, which the others skip
  // since they point users to that tour first
  introSteps(intro, { panels = true } = {}) {
    const ed = this.editor;
    const card = { title: () => TOURS[this.tourKey].title, text: () => intro };
    if (!panels) return [card];
    return [
      card,
      {
        title: 'The preview and Animation Panel',
        panel: () => ed.animationPanel,
        target: () => '#animationPanel',
        text: () => paras(
          'A preview of the currently selected mode is animated in the middle of the screen.',
          'The <b>Animation Panel</b> adjusts how the preview is animated, for example: speed, trail, dot size and shape.',
          'The Animation settings are only for the visualization on the screen, not the device.',
        ),
      },
      {
        title: 'Arrange your workspace',
        panel: () => ed.layoutPanel,
        target: () => '#layoutPanel',
        text: () => paras(
          'The <b>Layout Panel</b> manages the workspace, drag any panel by its header to move it around.',
          'Panels can be docked on the sides of the workspace or below other panels.',
          'Select from various panel layout presets, then Save, Export, or Import your custom panel arrangements.',
        ),
      },
      {
        title: 'Help & About',
        panel: () => ed.aboutPanel,
        target: () => '#aboutPanel',
        text: () => paras(
          '<b>Wiki</b> opens the full guide.',
          '<b>Community</b> opens the mode and pattern sharing database.',
          '<b>Github</b> opens the source code repository for Vortex Engine.',
          '<b>Welcome</b> brings back the <b>Welcome Panel</b> and these tours.',
          'Right-click any panel and choose <b>Help</b> to read about that panel.',
        ),
      },
    ];
  }

  pickDeviceStep() {
    const ed = this.editor;
    return {
      title: 'Pick your device',
      panel: () => ed.devicePanel,
      target: () => '#deviceTypeContainer',
      text: () => paras(
        'Pick a device with the <b>Device Controls Panel</b> to build modes for that device.',
        'Selecting a device changes the preview animation and led selection options to represent the leds of that device.',
        'Nothing needs to be plugged in to select a Device.',
        'The USB button connects a device that is plugged into the PC, but that won\'t be covered in this tour.',
      ),
      require: () => this.hasDevice,
      requireHint: 'Pick a device to continue',
      done: () => this.hasDevice,
    };
  }

  connectStep({ title = 'Connect a device', device = null, text } = {}) {
    const ed = this.editor;
    const ok = () => this.isConnected && (!device || ed.vortexPort.name === device);
    return {
      title,
      panel: () => ed.devicePanel,
      target: () => '#connectDeviceButton',
      text: () => (ok()
        ? `Your <b>${ed.vortexPort.name || ed.devicePanel.selectedDevice}</b> is connected.`
        : text || paras(
          `Turn your device on and plug it in over USB.`,
          'Click the connect button.',
          'Your browser will ask which device to use.',
        )),
      require: ok,
      requireHint: `Connect ${device ? `a ${device}` : 'a device'} to continue`,
      done: ok,
    };
  }

  pullStep(what = 'device') {
    const ed = this.editor;
    return {
      title: 'Load the modes',
      panel: () => ed.modesPanel,
      target: () => '#pullFromDeviceButton',
      text: () => paras(
        `Now the modes on your ${what} need to be loaded into the <b>Modes List</b> of the editor.`,
        'Click <b>Load Modes from Device</b>.',
      ),
      clicks: '#pullFromDeviceButton',
      done: () => this.flags.clicked,
    };
  }

  // ledTutorial: walk through every way of selecting LEDs (Make a Mode), or
  // just one step that points back to that tour (tours that follow it)
  editSteps({ ledTutorial = true } = {}) {
    const ed = this.editor;
    return [
      {
        title: 'Select a mode',
        panel: () => ed.modesPanel,
        target: () => '#modesListContainer',
        text: () => paras(
          'Now that the modes have been loaded into the editor, select one to edit.',
          '<b>Click a mode</b> in the list to make changes to it.',
        ),
        clicks: '#modesListContainer .mode-entry',
        done: () => this.flags.clicked,
      },
      // ── LED selection ──
      ...(ledTutorial ? this.ledSteps() : [this.ledBriefStep()]),
      {
        title: 'Change the colors',
        panel: () => ed.colorsetPanel,
        // follow the color picker when it opens so the card sits beside it
        target: () => (this.pickerOpen ? '#colorPickerPanel' : '#colorsetPanel'),
        wikiPanel: () => (this.pickerOpen ? ed.colorPickerPanel : ed.colorsetPanel),
        // don't leave the picker floating over the next steps
        require: () => !this.pickerOpen,
        requireHint: 'Close the color picker to continue',
        text: () => (this.pickerOpen
          ? paras(
            'Drag in the square or the hue bar, or type a value.',
            'Every <span class="tutorial-led yellow"></span><b>selected</b> LED changes as you go.',
            'Dark colors will appear much different on the LEDs than they look on the preview, black is OFF on an LED but not on a screen.',
            'Close the picker (<b>×</b>) to continue.',
          )
          : paras(
            'This is the colorset for the <span class="tutorial-led green"></span><b>source</b> led, the pattern will cycle through these colors.',
            'Changes here are applied to every <span class="tutorial-led yellow"></span><b>selected</b> LED.',
            '<b>Click a color</b> to change it, or <b>+</b> to add a new color to the set (max 8).',
            'The <b>down arrow</b> under the colors opens the random generator.',
            'Add, edit or remove colors till satisfied then click <b>Next</b> to continue reading.',
          )),
      },
      {
        title: 'Pick a pattern',
        panel: () => ed.patternPanel,
        target: () => '#patternDropdownContainer',
        text: () => paras(
          'The pattern decides how the colors blink, strobe and blend.',
          'Pick one from the list and watch the preview.',
          'It applies to the <span class="tutorial-led green"></span><b>source</b> and every '
            + '<span class="tutorial-led yellow"></span><b>selected</b> LED.',
          'The arrow below opens timing controls. They\'re optional and advanced.',
        ),
        events: ['patternChange'],
        done: () => this.flags.event,
      },
      {
        title: 'Try a community mode',
        optional: true,
        panel: () => ed.communityBrowserPanel,
        // follow the "made for a different device" prompt when it opens
        target: () => (this.convertOpen ? '#modal_conversion .modal-content' : '#communityBrowserPanel'),
        text: () => (this.convertOpen
          ? paras('This mode was made for a different device. Choose how to load it:')
            + '<ul><li><b>Switch</b> changes to its device, so you see it exactly as made.</li>'
            + '<li><b>Convert</b> keeps your device and adapts the mode to it.</li></ul>'
          : paras(
            'Want ideas? Click any mode here to load it as the current mode.',
            'Modes from any device work. They\'re automatically converted to fit the selected device.',
            'Use the device filter buttons to narrow the list.',
            'Right-click a mode to add it as a new mode instead.',
            'This step is optional. Click <b>Next</b> to skip.',
          )),
        clicks: '#communityBrowserPanel .vcb-entry',
        require: () => !this.convertOpen,
        requireHint: 'Choose Switch or Convert to continue',
        // wait for the prompt to be answered before moving on
        done: () => this.flags.clicked && !this.convertOpen,
      },
    ];
  }

  // A run of short steps that each make the user try one way of selecting
  // LEDs. Every step needs its action done before Next unlocks. A mode with
  // a multi-LED pattern can't have single LEDs picked, so it gets one
  // explanation step instead.
  // a single LED step for tours that come after Make a Mode
  ledBriefStep() {
    const ed = this.editor;
    const multi = () => {
      try { return ed.ledSelectPanel.isCurModeMultiLed(); } catch { return false; }
    };
    return {
      title: 'Select LEDs',
      panel: () => ed.ledSelectPanel,
      target: () => '#ledSelectPanel',
      text: () => (multi()
        ? paras(
          'This mode uses a <b>multi-LED</b> pattern, so it plays across all LEDs together.',
          `Either change the pattern to a single-led pattern, go back and select a different mode, or proceed with the multi-led mode and edit the colors.`,
        )
        : paras(
          'Select the LEDs you want to edit.',
          'The <b>Make a Mode</b> tour covers the different ways of selecting LEDs.',
          'Click <b>Next</b> when you\'re ready.',
        )),
    };
  }

  ledSteps() {
    const ed = this.editor;
    const multi = () => {
      try { return ed.ledSelectPanel.isCurModeMultiLed(); } catch { return false; }
    };
    const single = () => !multi();
    const g = () => this.flags.gesture; // last press-and-release in the panel
    const green = '<span class="tutorial-led green"></span>';
    const yellow = '<span class="tutorial-led yellow"></span>';
    const base = {
      panel: () => ed.ledSelectPanel,
      target: () => '#ledSelectPanel',
      wikiPanel: () => ed.ledSelectPanel,
    };
    const step = (o) => ({ ...base, when: single, ...o, require: o.done });
    return [
      {
        ...base,
        title: 'Choose LEDs',
        when: single,
        text: () => paras(
          'Every LED can have its own colors and pattern.',
          'Here you pick which LEDs to edit.',
        )
          + `<ul><li>${green}<b>Source</b>: the LED whose colors and pattern are shown.</li>`
          + `<li>${yellow}<b>Selected</b>: LEDs that get the same changes.</li></ul>`
          + paras('Next, try each way of selecting.'),
      },
      step({
        title: 'Deselect everything',
        text: () => paras(
          '<b>Click empty space</b> around the device to deselect every LED.',
          'The <b>None</b> button does the same.',
        ),
        requireHint: 'Deselect all LEDs to continue',
        done: () => this._ledCount() === 0,
      }),
      step({
        title: 'Select one LED',
        text: () => paras(
          `The main selected led is called the <b>source led</b>, the colorset and pattern panels in the next steps will always show the colorset and pattern of the <b>source led</b>.`,
          `<b>Click any LED</b> and it will become the source led and turn ${green}<b>green</b>.`,
        ),
        requireHint: () => (this._ledCount() > 1 ? 'Click just one LED' : 'Click an LED to continue'),
        done: () => !!g() && this._ledCount() === 1,
      }),
      step({
        title: 'Drag a box',
        text: () => paras(
          'Multiple leds can be selected at once, one way is with a selection box.',
          `The first selected led is always the ${green}source led, the rest are selected leds that appear ${yellow}<b>yellow</b>.`,
          '<b>Press and drag</b> across the device to draw a box, every LED inside the selection box will be selected.',
        ),
        requireHint: 'Drag a box over two or more LEDs',
        done: () => !!g() && g().drag && this._ledCount() >= 2,
      }),
      step({
        title: 'Add LEDs with Shift',
        text: () => paras(
          'Another way to select multiple leds is by holding shift to add more selections while the other leds stay selected.',
          'Hold <b>Shift</b> and click an unselected LED to add it. Alternatively, shift + drag will add a whole box.',
        ),
        requireHint: 'Shift + click an unselected LED',
        done: () => !!g() && g().shift && this._ledCount() > g().before,
      }),
      step({
        title: 'Remove LEDs with Ctrl',
        text: () => paras(
          'Leds can also be removed from the selection with Ctrl.',
          'Hold <b>Ctrl</b> and click a selected LED to remove it, or Ctrl + drag to remove a whole box.',
        ),
        requireHint: () => (this._ledCount() === 0 ? 'Keep at least one LED selected' : 'Ctrl + click a selected LED'),
        done: () => !!g() && g().ctrl && this._ledCount() < g().before && this._ledCount() > 0,
      }),
      step({
        title: 'Choose the source',
        text: () => paras(
          `While leds are ${yellow}selected they can be clicked to change the ${green}source led`,
          `The <b>Colorset Panel</b> and <b>Pattern Panel</b> always show the colorset and pattern of the ${green}source led.`,
          `Click a ${yellow}<b>yellow</b> LED to change it to the source while the rest stay selected`,
        ),
        requireHint: () => (this._ledCount() < 2 ? 'Shift + click to select two or more LEDs first' : 'Click a yellow LED'),
        done: () => !!g() && !g().drag && this._ledCount() >= 2 && this._ledCount() === g().before
          && this._mainLed() !== g().main,
      }),
      {
        ...base,
        title: 'Choose LEDs',
        when: multi,
        text: () => paras(
          'This mode uses a <b>multi-LED</b> pattern. It plays across all LEDs together.',
          `Every LED shows as the ${green}source. Single LEDs can't be picked.`,
          'Click <b>Next</b> to edit the whole device.',
          'To pick LEDs one by one, choose a single-LED pattern in the Pattern step.',
        ),
      },
    ];
  }

  pushStep(what = 'device') {
    const ed = this.editor;
    return {
      title: `Save to your ${what}`,
      panel: () => ed.modesPanel,
      target: () => '#pushToDeviceButton',
      text: () => paras(
        `Next you can upload the modes back to your ${what}.`,
        `Click <b>Save Modes to Device</b> to send the <b>Modes List</b> back to the device.`,
        'This replaces the modes that previously stored on it.',
      ),
      clicks: '#pushToDeviceButton',
      done: () => this.flags.clicked,
    };
  }

  buildSteps(key) {
    const ed = this.editor;
    if (key === 'make') {
      return [
        ...this.introSteps(paras(
          'Learn to make a mode from scratch by following these steps.',
          'Complete the action to proceed to the next step, alternatively press <b>Next</b> to manually skip ahead.',
        )),
        this.pickDeviceStep(),
        {
          title: 'Create a mode',
          panel: () => ed.modesPanel,
          target: () => '#addModeButton',
          text: () => paras(
            'See the list of modes currently loaded into the editor in the <b>Modes List Panel</b>.',
            'Click <b>+</b> to add a new mode to the list.',
            'Each mode is one lightshow your device can display.',
            this.numModes > 0 && 'Already have modes? Just click <b>Next</b>.',
          ),
          clicks: '#addModeButton',
          done: () => this.flags.clicked,
        },
        ...this.editSteps(),
        {
          title: 'You made a mode',
          text: () => paras(
            'That\'s the whole loop: select a mode, choose LEDs, set colors and a pattern.',
            'Have your device handy?',
            'Take the <b>Edit a Device\'s Modes</b> tour next to learn about saving modes to a device.',
          ),
        },
      ];
    }
    if (key === 'device') {
      return [
        ...this.introSteps(paras(
          `If you haven't already, follow the <b>Make a Mode</b> tour first.`,
          'Learn to connect a device, load its modes, edit them, then save them back or share them with the community.',
          'Have your device and a USB cable ready.',
        ), { panels: false }),
        this.connectStep(),
        this.pullStep(),
        ...this.editSteps({ ledTutorial: false }),
        this.pushStep(),
        {
          title: 'You\'re all set',
          text: () => paras(
            'Your device now has your edited modes.',
            'Keep tweaking and save again any time.',
            'Check <b>Device Updates</b> now and then for new firmware.',
          ),
        },
      ];
    }
    // chromalink
    return [
      ...this.introSteps(paras(
        `Make sure to follow the <b>Make a Mode</b> and <b>Edit a Device's Modes</b> tours to get acquainted before this.`,
        'A Duo cannot interact with the editor over USB, it can only charge.',
        'With a <b>Chromalink</b> the Duo can be connected to the editor using the <b>Chromadeck</b> as a bridge.',
        'Have the Chromadeck, Chromalink, and a Duo ready then hit Start.'
      ), { panels: false }),
      this.connectStep({
        title: 'Connect the Chromadeck',
        device: 'Chromadeck',
        text: paras(
          `<b>Turn on the Chromadeck</b> then plug it in over USB and click the <b>Connect USB button</b>`,
        ),
      }),
      {
        title: 'Link the Duo',
        panel: () => ed.chromalinkPanel,
        target: () => '#chromalinkConnect',
        text: () => (ed.chromalinkPanel.isConnected
          ? paras(
            'The Duo is linked.',
            'The panel shows its firmware version and mode count.',
          )
          : paras(
            'Plug the <b>Chromalink</b> into the Chromadeck and make sure the Duo is <b>seated correctly</b> in it.',
            'Then click <b>Connect</b>.',
            'The editor switches to the Duo and shows its version and mode count.',
            'If an update is available, <b>Update</b> flashes the latest firmware.',
          )),
        require: () => ed.chromalinkPanel.isConnected,
        requireHint: 'Link the Duo to continue',
        done: () => ed.chromalinkPanel.isConnected,
      },
      this.pullStep('Duo'),
      ...this.editSteps({ ledTutorial: false }),
      this.pushStep('Duo'),
      {
        title: 'You\'re all set',
        text: () => paras(
          'Your Duo now has your edited modes.',
          'Click <b>Disconnect</b> in the <b>Chromalink Panel</b> to edit the Chromadeck\'s own modes again.',
          'Then dock the next Duo.',
        ),
      },
    ];
  }

  // ── lifecycle ──

  // open the tour picker
  start() {
    if (this.active) this.stop();
    this.active = true;
    this._build();
    document.addEventListener('click', this._onClick, true);
    document.addEventListener('pointerdown', this._onPointerDown, true);
    document.addEventListener('pointerdown', this._onGestureDown, true);
    document.addEventListener('pointerup', this._onGestureUp, true);
    document.addEventListener('ledsChange', this._onEvent);
    document.addEventListener('patternChange', this._onEvent);
    document.addEventListener('keydown', this._onKey);
    this.showPicker();
    this._raf = requestAnimationFrame(this._tick);
  }

  showPicker() {
    this._restorePanel();
    clearTimeout(this._advanceTimer);
    this._advanceTimer = null;
    this.tourKey = null;
    this.steps = null;
    this.index = -1;
    this._renderedKey = '';
    this.card.classList.add('picking');
    this.card.querySelector('.tutorial-wiki').style.display = 'none';
    this.card.querySelector('.tutorial-count').textContent = 'Guided tours';
    this.card.querySelector('.tutorial-title').textContent = 'Which tour do you want?';
    this.card.querySelector('.tutorial-text').innerHTML = Object.entries(TOURS).map(([key, t]) => `
      <button class="tutorial-choice" data-tour="${key}">
        <i class="${t.icon}"></i>
        <span><b>${t.title}</b><small>${t.desc}</small></span>
      </button>`).join('');
    for (const btn of this.card.querySelectorAll('.tutorial-choice')) {
      btn.addEventListener('click', () => this.startTour(btn.dataset.tour));
    }
  }

  startTour(key) {
    this.tourKey = key;
    this.steps = this.buildSteps(key);
    this.card.classList.remove('picking');
    this.go(0);
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    clearTimeout(this._advanceTimer);
    cancelAnimationFrame(this._raf);
    document.removeEventListener('click', this._onClick, true);
    document.removeEventListener('pointerdown', this._onPointerDown, true);
    document.removeEventListener('pointerdown', this._onGestureDown, true);
    document.removeEventListener('pointerup', this._onGestureUp, true);
    document.removeEventListener('ledsChange', this._onEvent);
    document.removeEventListener('patternChange', this._onEvent);
    document.removeEventListener('keydown', this._onKey);
    this._restorePanel();
    this.ring?.remove();
    this.card?.remove();
    this.ring = this.card = null;
  }

  go(index, dir = 1) {
    clearTimeout(this._advanceTimer);
    this._advanceTimer = null;
    // skip steps that don't apply right now (e.g. LED picking on a multi-LED mode)
    while (index >= 0 && index < this.steps.length && this.steps[index].when && !this.steps[index].when()) {
      index += dir;
    }
    if (index < 0) index = 0;
    if (index >= this.steps.length) {
      // finished the tour (not closed early): back to the welcome panel
      this.stop();
      this.editor.welcomePanel?.show();
      return;
    }
    this.index = index;
    this.flags = {};
    const step = this.steps[index];
    if (step.onEnter) step.onEnter();
    // a step that is already satisfied when it opens shouldn't skip itself
    this.wasDone = !!(step.done && step.done());
    this._revealPanel(step.panel && step.panel());
    this._renderedKey = '';
    this._render();
    // the panel may animate open; place things once it has settled
    setTimeout(() => this._scrollTargetIntoView(), 250);
  }

  next() { this.go(this.index + 1); }
  // Back from a tour's first step returns to the picker
  back() {
    if (this.index <= 0) this.showPicker();
    else this.go(this.index - 1, -1);
  }

  // ── events ──

  _onClick(e) {
    const step = this.steps?.[this.index];
    if (!step || !step.clicks) return;
    if (this.card && this.card.contains(e.target)) return;
    if (e.target.closest && e.target.closest(step.clicks)) this.flags.clicked = true;
  }

  // pointerdown (not click) so a box-drag that ends outside the panel counts
  _onPointerDown(e) {
    const step = this.steps?.[this.index];
    if (!step || !step.touches) return;
    if (e.target.closest && e.target.closest(step.touches)) this.flags.touched = true;
  }

  // remember how each press in the LED panel went (drag? shift? ctrl?) and
  // what the selection was before it, so steps can check the result
  _onGestureDown(e) {
    if (!this.steps || !e.target.closest || !e.target.closest('#ledSelectPanel')) return;
    this._press = { x: e.clientX, y: e.clientY, before: this._ledCount(), main: this._mainLed() };
  }

  _onGestureUp(e) {
    const p = this._press;
    this._press = null;
    if (!p || !this.steps) return;
    this.flags.gesture = {
      drag: Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4,
      shift: e.shiftKey,
      ctrl: e.ctrlKey || e.metaKey,
      before: p.before,
      main: p.main,
    };
  }

  _onEvent(e) {
    const step = this.steps?.[this.index];
    if (step && step.events && step.events.includes(e.type)) this.flags.event = true;
  }

  _onKey(e) {
    if (e.key === 'Escape') this.stop();
  }

  _tick() {
    if (!this.active) return;
    if (!this.steps) {
      // picker: centered, nothing ringed
      this._position();
      this._raf = requestAnimationFrame(this._tick);
      return;
    }
    const step = this.steps[this.index];
    this._render();
    this._position();
    // move on once the step's action happens (only if it wasn't already done)
    if (step.done && !step.manual && !this._advanceTimer) {
      const done = step.done();
      if (done && !this.wasDone) {
        this._advanceTimer = setTimeout(() => this.next(), AUTO_ADVANCE_MS);
      } else if (!done) {
        this.wasDone = false;
      }
    }
    this._raf = requestAnimationFrame(this._tick);
  }

  // ── panels ──

  // put back a panel the previous step expanded, unless it's needed again
  _restorePanel(keep = null) {
    const dm = this.editor.dockManager;
    if (this._keptOpen && dm && this._keptOpen !== keep) {
      dm.setKeepOpen(this._keptOpen.panel.id, false);
      this._keptOpen = null;
    }
    const p = this._expanded;
    this._expanded = null;
    if (!p || p === keep) {
      if (p) this._expanded = p;
      return;
    }
    // instantly: animating this shut while the next panel animates open made
    // a floating stack briefly overflow, and the dock's auto-collapse then
    // shut the panel we were trying to show
    if (!p.isCollapsed) p.setCollapsed(true, true);
  }

  _revealPanel(panel) {
    this._restorePanel(panel);
    if (!panel) return;
    const dm = this.editor.dockManager;
    // never let overflow handling collapse the panel this step is about
    if (dm) {
      dm.setKeepOpen(panel.panel.id, true);
      this._keptOpen = panel;
    }
    if (!panel.isVisible) panel.show();
    if (panel.isCollapsed) {
      panel.setCollapsed(false);
      this._expanded = panel; // collapse it again when the step ends
    }
    if (dm && dm.panels.get(panel.panel.id)?.floating) {
      dm._bringFloatingToFront(panel.panel);
    }
  }

  // the wiki page for the panel this step explains (steps can override with
  // `wikiPanel`, or opt out with `wikiPanel: () => null`)
  _wiki() {
    const step = this.steps?.[this.index];
    if (!step) return null;
    const panel = step.wikiPanel ? step.wikiPanel() : step.panel && step.panel();
    if (!panel || !panel.wikiUrl) return null;
    const title = panel.panel.title;
    return { url: panel.wikiUrl, title, label: panel.wikiLabel || `The ${title} panel on the wiki` };
  }

  _targetEl() {
    const step = this.steps?.[this.index];
    if (!step || !step.target) return null;
    const el = document.querySelector(step.target());
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? el : null;
  }

  // the part of el actually on screen: clipped by every scrolling/clipping
  // ancestor, so a long list ringed inside its scroll box doesn't spill past it
  _visibleRect(el) {
    const r = el.getBoundingClientRect();
    let { top, left, bottom, right } = r;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (!/(auto|scroll|hidden|clip)/.test(cs.overflowX + cs.overflowY)) continue;
      const pr = p.getBoundingClientRect();
      if (/(auto|scroll|hidden|clip)/.test(cs.overflowY)) {
        top = Math.max(top, pr.top);
        bottom = Math.min(bottom, pr.bottom);
      }
      if (/(auto|scroll|hidden|clip)/.test(cs.overflowX)) {
        left = Math.max(left, pr.left);
        right = Math.min(right, pr.right);
      }
    }
    return { top, left, bottom: Math.max(top, bottom), right: Math.max(left, right) };
  }

  _scrollTargetIntoView() {
    const el = this._targetEl();
    if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ── DOM ──

  _build() {
    this.ring = document.createElement('div');
    this.ring.className = 'tutorial-ring';
    this.card = document.createElement('div');
    this.card.className = 'tutorial-card';
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-live', 'polite');
    this.card.innerHTML = `
      <div class="tutorial-top">
        <span class="tutorial-count"></span>
        <button class="tutorial-wiki"><i class="fa-solid fa-book-open"></i>Read more</button>
        <button class="tutorial-close" title="End tour (Esc)" aria-label="End tour">×</button>
      </div>
      <div class="tutorial-title"></div>
      <div class="tutorial-text"></div>
      <div class="tutorial-dots"></div>
      <div class="tutorial-nav">
        <button class="tutorial-back">Back</button>
        <span class="tutorial-hint"></span>
        <button class="tutorial-next">Next</button>
      </div>`;
    this.card.querySelector('.tutorial-close').addEventListener('click', () => this.stop());
    this.card.querySelector('.tutorial-wiki').addEventListener('click', () => {
      const w = this._wiki();
      if (w) this.editor.showHelpPopup(w.url, `${w.title} — Wiki`);
    });
    this.card.querySelector('.tutorial-back').addEventListener('click', () => this.back());
    this.card.querySelector('.tutorial-next').addEventListener('click', () => this.next());
    document.body.append(this.ring, this.card);
  }

  _render() {
    const step = this.steps[this.index];
    const val = (v) => (typeof v === 'function' ? v() : v);
    const title = val(step.title);
    const text = val(step.text);
    const blocked = step.require ? !step.require() : false;
    const done = step.done ? step.done() : false;
    const wiki = this._wiki();
    const hint = typeof step.requireHint === 'function' ? step.requireHint() : step.requireHint;
    const key = [this.index, title, text, blocked, done, wiki && wiki.url, hint].join('|');
    if (key === this._renderedKey) return;
    this._renderedKey = key;

    const last = this.index === this.steps.length - 1;
    const c = this.card;
    c.querySelector('.tutorial-count').textContent = `Step ${this.index + 1} of ${this.steps.length}`
      + (step.optional ? ' · optional' : '');
    c.querySelector('.tutorial-title').textContent = title;
    c.querySelector('.tutorial-text').innerHTML = text;
    const wikiBtn = c.querySelector('.tutorial-wiki');
    wikiBtn.style.display = wiki ? '' : 'none';
    if (wiki) {
      wikiBtn.title = wiki.label;
      wikiBtn.setAttribute('aria-label', wiki.label);
    }
    c.querySelector('.tutorial-dots').innerHTML = this.steps
      .map((_, i) => `<i class="${i < this.index ? 'past' : i === this.index ? 'now' : ''}"></i>`).join('');
    c.querySelector('.tutorial-back').textContent = this.index === 0 ? 'All tours' : 'Back';
    const nextBtn = c.querySelector('.tutorial-next');
    nextBtn.textContent = this.index === 0 ? 'Start' : last ? 'Finish' : 'Next';
    nextBtn.disabled = blocked;
    c.querySelector('.tutorial-hint').innerHTML = blocked
      ? (typeof step.requireHint === 'function' ? step.requireHint() : step.requireHint) || ''
      : done && step.done ? '<i class="fa-solid fa-check"></i> Done' : '';
  }

  _position() {
    const card = this.card;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const el = this._targetEl();
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;

    if (!el) {
      this.ring.style.display = 'none';
      card.style.left = `${Math.round((vw - cw) / 2)}px`;
      card.style.top = `${Math.round((vh - ch) / 2)}px`;
      return;
    }

    const r = this._visibleRect(el);
    // clamp the ring to the viewport so a tall panel still reads as ringed
    // (1px in from the screen edge, so a panel touching the edge still lines up)
    const top = Math.max(1, r.top - RING_PAD);
    const left = Math.max(1, r.left - RING_PAD);
    const bottom = Math.min(vh - 1, r.bottom + RING_PAD);
    const right = Math.min(vw - 1, r.right + RING_PAD);
    Object.assign(this.ring.style, {
      display: 'block',
      left: `${left}px`,
      top: `${top}px`,
      width: `${Math.max(0, right - left)}px`,
      height: `${Math.max(0, bottom - top)}px`,
    });

    // try right, left, below, above the target; take the first that fits
    const spots = [
      { x: right + CARD_GAP, y: top, fits: right + CARD_GAP + cw <= vw - 8 },
      { x: left - CARD_GAP - cw, y: top, fits: left - CARD_GAP - cw >= 8 },
      { x: left, y: bottom + CARD_GAP, fits: bottom + CARD_GAP + ch <= vh - 8 },
      { x: left, y: top - CARD_GAP - ch, fits: top - CARD_GAP - ch >= 8 },
    ];
    const spot = spots.find((s) => s.fits) || { x: vw - cw - 16, y: vh - ch - 16 };
    const x = Math.min(Math.max(8, spot.x), vw - cw - 8);
    const y = Math.min(Math.max(8, spot.y), vh - ch - 8);
    card.style.left = `${Math.round(x)}px`;
    card.style.top = `${Math.round(y)}px`;
  }
}
