/* AxonPanel.js */
import Panel from './Panel.js';
import Notification from './Notification.js';
import { wikiUrl } from './wiki-url.js';

// The behaviours are a small graph of nodes: inputs read the sensor (or time),
// modifiers shape those values and outputs use them to change the leds. What
// each node type does comes from vortexlib (BehaviourNodeInfo) so the text
// stays with the engine code.
//
// A node here is { type: name in vortexLib.BehaviourNodeType, p1, p2,
// inputs: [index of the node feeding each input slot] }. The list is kept in
// the order the engine gets it: inputs, then modifiers, then outputs, and a
// node only reads from nodes before it so the graph can't loop (a loop would
// recurse forever in the engine).

const KINDS = [
  { kind: 'Input', title: 'Inputs', icon: 'fa-wave-square',
    about: 'What the Axon senses: motion, tilt or time' },
  { kind: 'Modifier', title: 'Modifiers', icon: 'fa-sliders',
    about: 'Optional, shape the values: scale, combine, smooth or switch them' },
  { kind: 'Output', title: 'Outputs', icon: 'fa-lightbulb',
    about: 'Change the leds by the value they are given' },
];
const KIND_RANK = { Input: 0, Modifier: 1, Output: 2 };

const node = (type, p1 = 0, p2 = 1, inputs = []) => ({ type, p1, p2, inputs });

// ready made graphs for common behaviours
const PRESETS = [
  {
    name: 'Brighter with motion',
    about: 'Dim while still, brighter the more the Axon moves',
    nodes: [
      node('NODE_INPUT_ACCEL_FILTERED'),
      node('NODE_FUNCTIONAL_BRIGHTNESS_SHIFT', -0.1, 2.5, [0]),
    ],
  },
  {
    name: 'Dimmer with motion',
    about: 'Full brightness while still, fades out the more it moves',
    nodes: [
      node('NODE_INPUT_CONSTANT', 1),
      node('NODE_INPUT_ACCEL_FILTERED'),
      node('NODE_MODIFIER_SUBTRACT', 0, 1, [0, 1]),
      node('NODE_FUNCTIONAL_BRIGHTNESS_SHIFT', 0.6, 2.5, [2]),
    ],
  },
  {
    name: 'Shake to fade into the next mode',
    about: 'The more it moves the more the next mode shows',
    nodes: [
      node('NODE_INPUT_ACCEL_FILTERED'),
      node('NODE_FUNCTIONAL_MODE_BLEND', 0.02, 3, [0]),
    ],
  },
  {
    name: 'Shake to switch to the next mode',
    about: 'Shows the next mode while shaking hard, no fading',
    nodes: [
      node('NODE_INPUT_ACCEL_FILTERED'),
      node('NODE_MODIFIER_THRESHOLD', 0.12, 1, [0]),
      node('NODE_FUNCTIONAL_MODE_BLEND', 0, 1, [1]),
    ],
  },
  {
    name: 'Flicker when shaken',
    about: 'Steady while still, flickers randomly while moving',
    nodes: [
      node('NODE_INPUT_CONSTANT', 1),
      node('NODE_INPUT_RANDOM'),
      node('NODE_INPUT_ACCEL_FILTERED'),
      node('NODE_INPUT_CONSTANT', 2.5),
      node('NODE_MODIFIER_MULTIPLY', 0, 1, [1, 2, 3]),
      node('NODE_MODIFIER_SUBTRACT', 0, 1, [0, 4]),
      node('NODE_FUNCTIONAL_BRIGHTNESS_SHIFT', 0, 1, [5]),
    ],
  },
  {
    name: 'Tilt to fade into the next mode',
    about: 'Level shows this mode, tipping it over fades to the next',
    nodes: [
      node('NODE_INPUT_ACCEL_TILT'),
      node('NODE_FUNCTIONAL_MODE_BLEND', 0.1, 1.4, [0]),
    ],
  },
  {
    name: 'Turn on its side to swap the leds',
    about: 'Rolling it onto its side either way swaps the two leds',
    nodes: [
      node('NODE_INPUT_ACCEL_ROLL'),
      node('NODE_MODIFIER_ABS', 0, 1, [0]),
      // past about 70 degrees
      node('NODE_MODIFIER_THRESHOLD', 1.2, 1, [1]),
      // an amount of 0.5 moves the pattern one led over, 1 would go all the
      // way round and back
      node('NODE_FUNCTIONAL_PATTERN_SHIFT', 0, 0.5, [2]),
    ],
  },
  {
    name: 'Breathe',
    about: 'Slowly fades in and out on its own, no motion needed',
    nodes: [
      node('NODE_INPUT_TIME'),
      node('NODE_INPUT_CONSTANT', 0.003),
      node('NODE_MODIFIER_MULTIPLY', 0, 1, [0, 1]),
      node('NODE_MODIFIER_SIN', 0, 1, [2]),
      node('NODE_FUNCTIONAL_BRIGHTNESS_SHIFT', -1, 0.5, [3]),
    ],
  },
];
const DEFAULT_PRESET = 0;

const STORAGE_KEY = 'axonBehaviours';
const MAX_NODES = 32;
const MAX_INPUTS = 4;

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

export default class AxonPanel extends Panel {
  constructor(editor) {
    const content = `
      <div class="axon-section-title">Motion</div>
      <div class="axon-motion">
        <div id="axonTiltPad" class="axon-tilt-pad" title="Drag to tilt the Axon, double click to level it">
          <div class="axon-tilt-cross"></div>
          <div id="axonTiltDot" class="axon-tilt-dot"></div>
        </div>
        <div class="axon-motion-side">
          <button id="axonShake" class="axon-button" title="Hold to shake the Axon"><i class="fa-solid fa-hand"></i> Hold to shake</button>
          <label class="axon-slider-label" for="axonWiggle">Wiggle</label>
          <input id="axonWiggle" class="animation-slider" type="range" min="0" max="100" value="0" title="Keep the Axon moving gently">
          <div class="axon-readout">
            <div class="axon-meter-row"><span>Motion</span><div class="axon-meter"><div id="axonMotionBar"></div></div></div>
            <div class="axon-meter-row"><span>Pitch</span><span id="axonPitch">0°</span></div>
            <div class="axon-meter-row"><span>Roll</span><span id="axonRoll">0°</span></div>
          </div>
        </div>
      </div>
      <div class="axon-section-head">
        <div class="axon-section-title">Behaviour</div>
        <div class="axon-behaviour-bar">
          <button id="axonPresets" class="axon-button" title="Load a ready made behaviour"><i class="fa-solid fa-wand-magic-sparkles"></i> Presets</button>
          <button id="axonClear" class="axon-button" title="Remove every node, the modes play as they are"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
      <div class="axon-flow-intro">Values flow down: inputs feed modifiers, which feed outputs that change the leds. Hover anything to see what it does.</div>
      <div id="axonFlow" class="axon-flow"></div>
      <button id="axonSend" class="axon-button axon-send" title="Send the behaviour to the connected Axon">
        <i class="fa-solid fa-upload"></i> Send to Axon
      </button>
    `;
    super(editor, 'axonPanel', content, 'Axon Motion');
    this.editor = editor;
    this.wikiUrl = wikiUrl('/lightshow-lol/');
    this.nodes = [];
    this.tilt = { x: 0, y: 0 };
    this.shaking = false;
    this.wiggle = 0;
    // null until the first device check so it always sets the panel state
    this.active = null;
    this._modeSig = '';
    this._sendTimer = null;
    this._frame = this._frame.bind(this);
  }

  initialize() {
    const lib = this.editor.vortexLib;
    // without a vortexlib that has the Axon the device isn't offered at all
    this.supported = typeof lib.BehaviourNodeInfo === 'function'
      && typeof this.editor.vortex.behaviours === 'function';
    this._loadTypes();
    this._loadNodes();
    this._bindMotion();
    this._createTooltip();

    this.panel.querySelector('#axonPresets').addEventListener('click', (e) => {
      e.stopPropagation();
      this._showPresetMenu(e.currentTarget);
    });
    this.panel.querySelector('#axonClear').addEventListener('click', () => {
      this.nodes = [];
      this._nodesChanged();
    });
    this.panel.querySelector('#axonSend').addEventListener('click', () => this.sendToDevice(true));
    document.addEventListener('pointerdown', (e) => {
      if (this._menu && !this._menu.contains(e.target)) this._closeMenu();
    });

    this.renderNodes();
    this._updateActive(this.editor.devicePanel?.selectedDevice);
  }

  // the node types and their descriptions from vortexlib, by enum name
  _loadTypes() {
    this.types = {};
    this.typeList = [];
    if (!this.supported) return;
    const lib = this.editor.vortexLib;
    for (const [key, entry] of Object.entries(lib.BehaviourNodeType)) {
      if (!entry || typeof entry.value !== 'number') continue;
      const info = lib.BehaviourNodeInfo(entry.value);
      if (!info) continue;
      info.key = key;
      this.types[key] = info;
      this.typeList.push(info);
    }
    this.typeList.sort((a, b) => a.type - b.type);
  }

  // ---------------------------------------------------------------- devices

  async onDeviceSelected(deviceName) {
    this._updateActive(deviceName);
  }

  async onDeviceConnect(deviceName) {
    this._updateActive(deviceName);
    if (deviceName === 'Axon') {
      this._ensurePlaced();
      this.show();
      if (this.nodes.length) {
        this.sendToDevice(false);
      }
    }
    this._updateSendButton();
  }

  async onDeviceDisconnect() {
    this._updateSendButton();
  }

  _isAxon(deviceName) {
    return this.supported && deviceName === 'Axon';
  }

  _updateActive(deviceName) {
    const active = this._isAxon(deviceName);
    if (active === this.active) {
      this._updateSendButton();
      return;
    }
    this.active = active;
    this.setInactive(active ? null : 'Select the Axon to simulate motion and edit behaviours');
    if (active) {
      this._ensurePlaced();
      this.applyToEngine();
      if (!this._rafId) {
        this._rafId = requestAnimationFrame(this._frame);
      }
    } else {
      // don't leave the behaviours or a tilted sensor running on other devices
      this._clearEngine();
      this.editor.vortex.setAccelerometer?.(0, 0, 1000);
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      this._closeMenu();
      this._hideTip();
    }
    this._updateSendButton();
  }

  // a layout saved before this panel existed doesn't place it anywhere, so
  // float it on the right the first time the Axon is used
  _ensurePlaced() {
    const dm = this.editor.dockManager;
    const record = dm?.panels?.get(this.id);
    if (!record || this.editor.detectMobile()) return;
    if (!record.dock && !record.floating) {
      dm.floatPanel(this.id, 0, 80, { edgeX: 'right', gapX: 0 });
      dm.saveLayout();
    }
  }

  // ----------------------------------------------------------------- motion

  _bindMotion() {
    const pad = this.panel.querySelector('#axonTiltPad');
    const setFromEvent = (e) => {
      const r = pad.getBoundingClientRect();
      let x = ((e.clientX - r.left) / r.width) * 2 - 1;
      let y = ((e.clientY - r.top) / r.height) * 2 - 1;
      // keep it inside the circle
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      this.tilt = { x, y };
      this._drawTilt();
    };
    pad.addEventListener('pointerdown', (e) => {
      pad.setPointerCapture(e.pointerId);
      this._draggingTilt = true;
      setFromEvent(e);
    });
    pad.addEventListener('pointermove', (e) => {
      if (this._draggingTilt) setFromEvent(e);
    });
    const endDrag = () => { this._draggingTilt = false; };
    pad.addEventListener('pointerup', endDrag);
    pad.addEventListener('pointercancel', endDrag);
    pad.addEventListener('dblclick', () => {
      this.tilt = { x: 0, y: 0 };
      this._drawTilt();
    });

    const shake = this.panel.querySelector('#axonShake');
    const startShake = (e) => { e.preventDefault(); this.shaking = true; shake.classList.add('active'); };
    const stopShake = () => { this.shaking = false; shake.classList.remove('active'); };
    shake.addEventListener('pointerdown', startShake);
    shake.addEventListener('pointerup', stopShake);
    shake.addEventListener('pointerleave', stopShake);
    shake.addEventListener('pointercancel', stopShake);

    const wiggle = this.panel.querySelector('#axonWiggle');
    const setWiggle = () => {
      this.wiggle = parseInt(wiggle.value) / 100;
      wiggle.style.setProperty('--slider-fill', `${wiggle.value}%`);
    };
    wiggle.addEventListener('input', setWiggle);
    setWiggle();
    this._drawTilt();
  }

  _drawTilt() {
    const dot = this.panel.querySelector('#axonTiltDot');
    dot.style.left = `${50 + this.tilt.x * 50}%`;
    dot.style.top = `${50 + this.tilt.y * 50}%`;
  }

  // the reading the simulated sensor gets: gravity for the tilt plus any
  // shaking, in milli-g
  _sample(now) {
    // the pad's x tilts side to side (roll) and y forward and back (pitch)
    const roll = this.tilt.x * (Math.PI / 2) * 0.98;
    const pitch = -this.tilt.y * (Math.PI / 2) * 0.98;
    let x = -Math.sin(pitch) * 1000;
    let y = Math.cos(pitch) * Math.sin(roll) * 1000;
    let z = Math.cos(pitch) * Math.cos(roll) * 1000;
    const t = now / 1000;
    if (this.shaking) {
      const a = 1800;
      x += a * Math.sin(t * 2 * Math.PI * 7);
      y += a * 0.6 * Math.sin(t * 2 * Math.PI * 9 + 1);
      z += a * 0.4 * Math.sin(t * 2 * Math.PI * 5 + 2);
    }
    if (this.wiggle > 0) {
      const a = 900 * this.wiggle;
      x += a * Math.sin(t * 2 * Math.PI * 2.5);
      y += a * 0.7 * Math.sin(t * 2 * Math.PI * 1.7 + 1);
    }
    return [Math.round(x), Math.round(y), Math.round(z)];
  }

  _frame(now) {
    this._rafId = null;
    if (!this.active) return;
    const vortex = this.editor.vortex;
    const [x, y, z] = this._sample(now);
    vortex.setAccelerometer(x, y, z);

    // the blend nodes play a copy of the next mode, refresh it when the modes
    // change. Editing the next mode means selecting it which changes the index
    const modes = vortex.engine().modes();
    const sig = `${modes.numModes()}:${modes.curModeIndex()}`;
    if (sig !== this._modeSig) {
      this._modeSig = sig;
      this.refreshOtherMode();
    }

    // readouts, throttled
    if (!this._lastReadout || now - this._lastReadout > 60) {
      this._lastReadout = now;
      const acc = vortex.accelerometer();
      const bar = this.panel.querySelector('#axonMotionBar');
      bar.style.width = `${Math.min(100, acc.filtered() * 100)}%`;
      this.panel.querySelector('#axonPitch').textContent = `${Math.round(acc.pitch() * 180 / Math.PI)}°`;
      this.panel.querySelector('#axonRoll').textContent = `${Math.round(acc.roll() * 180 / Math.PI)}°`;
      this._updateLiveValues();
    }
    this._rafId = requestAnimationFrame(this._frame);
  }

  // ------------------------------------------------------------- behaviours

  _kindOf(n) {
    return this.types[n.type]?.kind;
  }

  _loadNodes() {
    if (!this.supported) return;
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (Array.isArray(saved)) {
        this.nodes = this._sanitize(saved);
        return;
      }
    } catch (e) {
      // bad saved data, start from the default
    }
    this.nodes = this._sanitize(structuredClone(PRESETS[DEFAULT_PRESET].nodes));
  }

  // only known types, kept in input, modifier, output order, with inputs that
  // point at earlier nodes that aren't outputs (an output gives no value)
  _sanitize(nodes) {
    const list = nodes.slice(0, MAX_NODES).map((n, i) => ({ n, i }))
      .filter(({ n }) => n && this.types[n.type]);
    // stable sort by kind, remembering where each node moved to
    list.sort((a, b) => (KIND_RANK[this._kindOf(a.n)] - KIND_RANK[this._kindOf(b.n)]) || (a.i - b.i));
    const moved = new Map(list.map(({ i }, to) => [i, to]));
    return list.map(({ n }, i) => {
      const info = this.types[n.type];
      const inputs = (Array.isArray(n.inputs) ? n.inputs : [])
        .map(j => moved.get(Number(j)))
        .filter(j => j !== undefined && j < i && this._kindOf(list[j].n) !== 'Output')
        .slice(0, Math.min(MAX_INPUTS, info.inputs.length));
      return {
        type: n.type,
        p1: Number.isFinite(+n.p1) ? +n.p1 : 0,
        p2: Number.isFinite(+n.p2) ? +n.p2 : 1,
        inputs,
      };
    });
  }

  _saveNodes() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.nodes));
    } catch (e) {
      // storage unavailable
    }
  }

  _nodesChanged(rerender = true) {
    this.nodes = this._sanitize(this.nodes);
    this._saveNodes();
    if (rerender) this.renderNodes();
    if (this.active) {
      this.applyToEngine();
      this._queueSend();
    }
  }

  _clearEngine() {
    if (typeof this.editor.vortex.behaviours !== 'function') return;
    this.editor.vortex.behaviours().clear();
  }

  // load the nodes into vortexlib so the lightshow plays them
  applyToEngine() {
    const lib = this.editor.vortexLib;
    const behaviours = this.editor.vortex.behaviours();
    behaviours.clear();
    for (const n of this.nodes) {
      behaviours.create(lib.BehaviourNodeType[n.type], n.p1, n.p2);
    }
    this.nodes.forEach((n, i) => {
      // only filled input slots, in order, the engine reads them by position
      n.inputs.forEach(j => behaviours.connect(j, i));
    });
    this.refreshOtherMode();
  }

  refreshOtherMode() {
    if (!this.active) return;
    this.editor.vortex.behaviours().copyNextMode();
  }

  _queueSend() {
    if (!this._canSend()) return;
    clearTimeout(this._sendTimer);
    this._sendTimer = setTimeout(() => this.sendToDevice(false), 300);
  }

  _canSend() {
    const port = this.editor.vortexPort;
    return this.active && port.isActive() && port.name === 'Axon';
  }

  _updateSendButton() {
    const btn = this.panel.querySelector('#axonSend');
    if (btn) btn.disabled = !this._canSend();
  }

  async sendToDevice(notify) {
    if (!this._canSend()) {
      if (notify) Notification.failure('Connect an Axon first');
      return;
    }
    this.applyToEngine();
    const ok = await this.editor.vortexPort.setBehaviours(this.editor.vortexLib, this.editor.vortex);
    if (notify) {
      if (ok) Notification.success('Sent the behaviour to the Axon');
      else Notification.failure('Failed to send the behaviour');
    }
  }

  // ------------------------------------------------------------ editing

  // add a node of a type at the end of its kind's lane, wiring its first input
  // to the nearest node above it so a new node does something straight away
  _addNode(typeKey) {
    if (this.nodes.length >= MAX_NODES) {
      Notification.failure(`The Axon holds at most ${MAX_NODES} nodes`);
      return;
    }
    const info = this.types[typeKey];
    const rank = KIND_RANK[info.kind];
    let at = this.nodes.findIndex(n => KIND_RANK[this._kindOf(n)] > rank);
    if (at < 0) at = this.nodes.length;
    // everything after the new node moves down one
    this.nodes.forEach(n => { n.inputs = n.inputs.map(j => (j >= at ? j + 1 : j)); });
    const p = info.params;
    const added = node(typeKey, p[0] ? p[0].default : 0, p[1] ? p[1].default : 1, []);
    if (info.inputs.length) {
      for (let j = at - 1; j >= 0; j--) {
        if (this._kindOf(this.nodes[j]) !== 'Output') {
          added.inputs.push(j);
          break;
        }
      }
    }
    this.nodes.splice(at, 0, added);
    this._nodesChanged();
  }

  _deleteNode(index) {
    this.nodes.splice(index, 1);
    // drop links to the removed node and renumber the ones after it
    this.nodes.forEach(n => {
      n.inputs = n.inputs.filter(j => j !== index).map(j => (j > index ? j - 1 : j));
    });
    this._nodesChanged();
  }

  // ------------------------------------------------------------ rendering

  _nodeName(i) {
    return `#${i + 1} ${this.types[this.nodes[i].type].name}`;
  }

  // the indexes of the nodes that read from node i
  _readersOf(i) {
    const readers = [];
    this.nodes.forEach((n, k) => { if (n.inputs.includes(i)) readers.push(k); });
    return readers;
  }

  renderNodes() {
    const flow = this.panel.querySelector('#axonFlow');
    this._hideTip();
    flow.innerHTML = '';
    this._valueEls = [];
    if (!this.supported) return;

    KINDS.forEach((lane, laneIndex) => {
      if (laneIndex > 0) {
        const arrow = document.createElement('div');
        arrow.className = 'axon-flow-arrow';
        arrow.innerHTML = '<i class="fa-solid fa-arrow-down"></i>';
        flow.appendChild(arrow);
      }
      const section = document.createElement('div');
      section.className = `axon-lane axon-kind-${lane.kind.toLowerCase()}`;
      section.innerHTML = `
        <div class="axon-lane-head">
          <span class="axon-lane-title"><i class="fa-solid ${lane.icon}"></i> ${lane.title}</span>
          <span class="axon-lane-about">${lane.about}</span>
        </div>
        <div class="axon-lane-nodes"></div>
        <button class="axon-lane-add" title="Add ${lane.kind.toLowerCase()} node"><i class="fa-solid fa-plus"></i> Add ${lane.kind.toLowerCase()}</button>
      `;
      const list = section.querySelector('.axon-lane-nodes');
      const indexes = this.nodes.map((n, i) => i).filter(i => this._kindOf(this.nodes[i]) === lane.kind);
      if (!indexes.length) {
        const empty = document.createElement('div');
        empty.className = 'axon-empty';
        empty.textContent = {
          Input: 'Nothing to react to yet, add an input such as Motion (smooth).',
          Modifier: 'None, inputs go straight to the outputs.',
          Output: 'Nothing changes the leds yet, add an output such as Brightness.',
        }[lane.kind];
        list.appendChild(empty);
      }
      indexes.forEach(i => list.appendChild(this._renderNode(i)));
      section.querySelector('.axon-lane-add').addEventListener('click', (e) => {
        e.stopPropagation();
        this._showTypeMenu(e.currentTarget, lane.kind);
      });
      flow.appendChild(section);
    });
    this._updateLiveValues();
  }

  _renderNode(i) {
    const n = this.nodes[i];
    const info = this.types[n.type];
    const kind = info.kind;
    const card = document.createElement('div');
    card.className = `axon-node axon-kind-${kind.toLowerCase()}`;
    card.dataset.index = i;

    const typeOptions = this.typeList.filter(t => t.kind === kind).map(t =>
      `<option value="${t.key}"${t.usable ? '' : ' disabled'}>${escapeHtml(t.name)}${t.usable ? '' : ' (not working)'}</option>`).join('');
    card.innerHTML = `
      <div class="axon-node-head">
        <span class="axon-node-index">#${i + 1}</span>
        <select class="axon-node-type">${typeOptions}</select>
        <span class="axon-node-value"><span class="axon-node-value-bar"></span><span class="axon-node-value-text">0</span></span>
        <button class="axon-node-delete" title="Remove this node"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <div class="axon-node-summary"></div>
      <div class="axon-node-body"></div>
      <div class="axon-node-feeds"></div>
    `;
    card.querySelector('.axon-node-summary').textContent = info.summary;
    this._setTip(card.querySelector('.axon-node-summary'), info.name, info.details, `Gives ${info.range}`);
    this._setTip(card.querySelector('.axon-node-value'), 'Live value',
      kind === 'Output'
        ? 'How much of the effect is being applied right now, from 0 (none) to 1 (full)'
        : 'What this node gives right now, move the Axon above to watch it change');

    const typeSelect = card.querySelector('.axon-node-type');
    typeSelect.value = n.type;
    this._setTip(typeSelect, info.name, info.details, `Gives ${info.range}`);
    typeSelect.addEventListener('change', () => {
      n.type = typeSelect.value;
      const t = this.types[n.type];
      n.inputs = n.inputs.slice(0, t.inputs.length);
      // params mean something else to the new type, start from its defaults
      n.p1 = t.params[0] ? t.params[0].default : 0;
      n.p2 = t.params[1] ? t.params[1].default : 1;
      this._nodesChanged();
    });
    card.querySelector('.axon-node-delete').addEventListener('click', () => this._deleteNode(i));

    const body = card.querySelector('.axon-node-body');
    // input slots, each reads from an earlier node that gives a value
    info.inputs.forEach((slot, s) => {
      const wrap = document.createElement('label');
      wrap.className = 'axon-node-field';
      const sources = this.nodes.slice(0, i).map((m, j) => j).filter(j => this._kindOf(this.nodes[j]) !== 'Output');
      const options = [`<option value="">${slot.optional ? '(none)' : '(pick a node)'}</option>`]
        .concat(sources.map(j => `<option value="${j}">${escapeHtml(this._nodeName(j))}</option>`));
      wrap.innerHTML = `<span class="axon-field-name"><i class="fa-solid fa-arrow-right-to-bracket"></i> ${escapeHtml(slot.name)}</span><select class="axon-node-source">${options.join('')}</select>`;
      const sel = wrap.querySelector('select');
      sel.value = n.inputs[s] !== undefined ? String(n.inputs[s]) : '';
      if (!sources.length) sel.disabled = true;
      if (!slot.optional && n.inputs[s] === undefined) wrap.classList.add('axon-field-missing');
      this._setTip(wrap, `${slot.name}${slot.optional ? ' (optional)' : ''}`, slot.help,
        'Pick the node this reads its value from');
      sel.addEventListener('change', () => {
        const inputs = info.inputs.map((_, k) => n.inputs[k]);
        inputs[s] = sel.value === '' ? undefined : parseInt(sel.value);
        // the engine fills slots in order, so drop gaps
        n.inputs = inputs.filter(v => v !== undefined);
        this._nodesChanged();
      });
      body.appendChild(wrap);
    });
    // params
    info.params.forEach((param, p) => {
      const key = p === 0 ? 'p1' : 'p2';
      const wrap = document.createElement('label');
      wrap.className = 'axon-node-field';
      wrap.innerHTML = `<span class="axon-field-name">${escapeHtml(param.name)}</span><input type="number" step="0.01" class="axon-node-param">`;
      const input = wrap.querySelector('input');
      input.value = n[key];
      this._setTip(wrap, param.name, param.help, `Starts at ${param.default}`);
      input.addEventListener('change', () => {
        const v = parseFloat(input.value);
        n[key] = Number.isFinite(v) ? v : 0;
        input.value = n[key];
        this._nodesChanged(false);
      });
      body.appendChild(wrap);
    });

    // where its value goes
    const feeds = card.querySelector('.axon-node-feeds');
    const missing = info.inputs.filter(s => !s.optional).length > n.inputs.length;
    if (kind === 'Output') {
      if (missing) {
        feeds.textContent = 'Pick a node for its Amount or it does nothing';
        feeds.classList.add('axon-feeds-warning');
      } else {
        feeds.innerHTML = '<i class="fa-solid fa-lightbulb"></i> Changes the leds';
      }
    } else {
      const readers = this._readersOf(i);
      if (missing) {
        feeds.textContent = 'Needs its inputs picked or it gives 0';
        feeds.classList.add('axon-feeds-warning');
      } else if (!readers.length) {
        feeds.textContent = 'Not used yet, pick it as the input of a node below';
        feeds.classList.add('axon-feeds-unused');
      } else {
        feeds.innerHTML = `<i class="fa-solid fa-arrow-down"></i> Feeds ${readers.map(k => escapeHtml(this._nodeName(k))).join(', ')}`;
      }
    }
    if (missing) card.classList.add('axon-node-incomplete');

    // highlight what it reads from and what reads it
    card.addEventListener('mouseenter', () => this._highlight(i, true));
    card.addEventListener('mouseleave', () => this._highlight(i, false));

    this._valueEls[i] = {
      text: card.querySelector('.axon-node-value-text'),
      bar: card.querySelector('.axon-node-value-bar'),
      unit: kind === 'Output' || /^0 (to|or) 1$/.test(info.range),
    };
    return card;
  }

  _highlight(i, on) {
    const related = new Set([...this.nodes[i].inputs, ...this._readersOf(i)]);
    this.panel.querySelectorAll('.axon-node').forEach(card => {
      const k = parseInt(card.dataset.index);
      card.classList.toggle('axon-node-focus', on && k === i);
      card.classList.toggle('axon-node-related', on && related.has(k));
      card.classList.toggle('axon-node-dim', on && k !== i && !related.has(k));
    });
  }

  // live values from the engine so you can watch the signal go through
  _updateLiveValues() {
    if (!this.active || !this._valueEls) return;
    const vortex = this.editor.vortex;
    if (typeof vortex.behaviourNodeValue !== 'function') return;
    this._valueEls.forEach((el, i) => {
      if (!el) return;
      const v = vortex.behaviourNodeValue(i);
      const a = Math.abs(v);
      el.text.textContent = a >= 100 ? Math.round(v)
        : a >= 10 ? v.toFixed(1)
          : (a >= 0.001 && a < 0.01) ? v.toPrecision(1) : v.toFixed(2);
      el.bar.style.width = el.unit ? `${Math.max(0, Math.min(1, v)) * 100}%` : '0';
    });
  }

  // ------------------------------------------------------------ menus

  _closeMenu() {
    if (this._menu) {
      this._menu.remove();
      this._menu = null;
    }
  }

  // a popup list under a button, items are { title, about, disabled, onPick }
  _openMenu(anchor, heading, items) {
    this._closeMenu();
    this._hideTip();
    const menu = document.createElement('div');
    menu.className = 'axon-menu';
    menu.innerHTML = `<div class="axon-menu-heading">${escapeHtml(heading)}</div>`;
    items.forEach(item => {
      const row = document.createElement('button');
      row.className = 'axon-menu-item';
      row.disabled = !!item.disabled;
      row.innerHTML = `<span class="axon-menu-title">${escapeHtml(item.title)}</span><span class="axon-menu-about">${escapeHtml(item.about)}</span>`;
      row.addEventListener('click', () => {
        this._closeMenu();
        item.onPick();
      });
      menu.appendChild(row);
    });
    document.body.appendChild(menu);
    const r = anchor.getBoundingClientRect();
    const w = Math.min(300, window.innerWidth - 16);
    menu.style.width = `${w}px`;
    menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;
    const below = window.innerHeight - r.bottom;
    menu.style.maxHeight = `${Math.max(160, Math.max(below, r.top) - 16)}px`;
    if (below >= 220 || below >= r.top) {
      menu.style.top = `${r.bottom + 4}px`;
    } else {
      menu.style.bottom = `${window.innerHeight - r.top + 4}px`;
    }
    this._menu = menu;
  }

  _showTypeMenu(anchor, kind) {
    const items = this.typeList.filter(t => t.kind === kind).map(t => ({
      title: t.name,
      about: t.usable ? t.summary : `Not working: ${t.unusableReason}`,
      disabled: !t.usable,
      onPick: () => this._addNode(t.key),
    }));
    this._openMenu(anchor, `Add ${kind.toLowerCase()}`, items);
  }

  // a short picture of a preset, like "Motion (smooth) → Brightness"
  _presetFlow(preset) {
    const names = (kind) => preset.nodes.filter(n => this.types[n.type]?.kind === kind)
      .map(n => this.types[n.type].name);
    const parts = [];
    const ins = [...new Set(names('Input'))];
    if (ins.length) parts.push(ins.join(' + '));
    parts.push(...names('Modifier'));
    parts.push(...names('Output'));
    return parts.join(' → ');
  }

  _showPresetMenu(anchor) {
    const items = PRESETS.map(p => ({
      title: p.name,
      about: `${p.about}\n${this._presetFlow(p)}`,
      onPick: () => {
        this.nodes = structuredClone(p.nodes);
        this._nodesChanged();
        Notification.success(`Loaded ${p.name}`);
      },
    }));
    this._openMenu(anchor, 'Load a preset (replaces the nodes below)', items);
  }

  // ------------------------------------------------------------ tooltips

  _createTooltip() {
    this._tip = document.createElement('div');
    this._tip.className = 'axon-tip';
    this._tip.style.display = 'none';
    document.body.appendChild(this._tip);
  }

  _setTip(el, title, text, foot) {
    // a short wait so moving the mouse across the panel doesn't flash tips
    const show = (e) => {
      clearTimeout(this._tipTimer);
      this._tipTimer = setTimeout(() => showNow(), e.type === 'focusin' ? 0 : 350);
    };
    const showNow = () => {
      if (this._menu || !el.isConnected) return;
      this._tip.innerHTML = `<div class="axon-tip-title">${escapeHtml(title)}</div>`
        + `<div class="axon-tip-text">${escapeHtml(text || '')}</div>`
        + (foot ? `<div class="axon-tip-foot">${escapeHtml(foot)}</div>` : '');
      this._tip.style.display = 'block';
      const r = el.getBoundingClientRect();
      const t = this._tip.getBoundingClientRect();
      const left = Math.max(8, Math.min(r.left, window.innerWidth - t.width - 8));
      let top = r.bottom + 6;
      if (top + t.height > window.innerHeight - 8) top = Math.max(8, r.top - t.height - 6);
      this._tip.style.left = `${left}px`;
      this._tip.style.top = `${top}px`;
    };
    el.addEventListener('mouseenter', show);
    el.addEventListener('focusin', show);
    el.addEventListener('mouseleave', () => this._hideTip());
    el.addEventListener('focusout', () => this._hideTip());
  }

  _hideTip() {
    clearTimeout(this._tipTimer);
    if (this._tip) this._tip.style.display = 'none';
  }
}
