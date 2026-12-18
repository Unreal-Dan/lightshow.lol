/* AxonPanel.js */
import Panel from './Panel.js';
import Notification from './Notification.js';
import { wikiUrl } from './wiki-url.js';

// The behaviour node types of the engine (Behaviours::NodeType). `key` is the
// name in vortexLib.BehaviourNodeType, `inputs` how many input slots the node
// reads (optional ones are marked), `params` what param1/param2 mean to it.
const NODE_TYPES = [
  // inputs
  { key: 'NODE_INPUT_TIME', label: 'Time', group: 'Input', inputs: [],
    help: 'Engine time in ticks (1000 per second)' },
  { key: 'NODE_INPUT_RANDOM', label: 'Random', group: 'Input', inputs: [],
    help: 'A new random value from 0 to 1 every time it is read' },
  { key: 'NODE_INPUT_CONSTANT', label: 'Constant', group: 'Input', inputs: [],
    params: ['Value'], help: 'A fixed value' },
  { key: 'NODE_INPUT_ACCEL_MOTION', label: 'Motion (mg)', group: 'Input', inputs: [],
    help: 'Strength of movement with gravity removed, in milli-g (around 0 to 2000)' },
  { key: 'NODE_INPUT_ACCEL_NORMALIZED', label: 'Motion 0-1', group: 'Input', inputs: [],
    help: 'Motion scaled to 0 (still) to 1 (strong movement)' },
  { key: 'NODE_INPUT_ACCEL_CURVED', label: 'Motion curved', group: 'Input', inputs: [],
    help: 'Motion 0-1 squared, small movements count for less' },
  { key: 'NODE_INPUT_ACCEL_FILTERED', label: 'Motion smooth', group: 'Input', inputs: [],
    help: 'Curved motion smoothed over time, the steadiest motion signal' },
  { key: 'NODE_INPUT_ACCEL_DIR_X', label: 'Direction X', group: 'Input', inputs: [],
    help: 'X of the direction of the reading, -1 to 1' },
  { key: 'NODE_INPUT_ACCEL_DIR_Y', label: 'Direction Y', group: 'Input', inputs: [],
    help: 'Y of the direction of the reading, -1 to 1' },
  { key: 'NODE_INPUT_ACCEL_DIR_Z', label: 'Direction Z', group: 'Input', inputs: [],
    help: 'Z of the direction of the reading, -1 to 1' },
  { key: 'NODE_INPUT_ACCEL_PITCH', label: 'Pitch', group: 'Input', inputs: [],
    help: 'Forward/back tilt in radians (-1.57 to 1.57)' },
  { key: 'NODE_INPUT_ACCEL_ROLL', label: 'Roll', group: 'Input', inputs: [],
    help: 'Side to side tilt in radians (-3.14 to 3.14)' },
  { key: 'NODE_INPUT_ACCEL_TILT', label: 'Tilt', group: 'Input', inputs: [],
    help: 'How far from level in any direction, 0 to 1' },
  // modifiers
  { key: 'NODE_MODIFIER_ABS', label: 'Abs', group: 'Modifier', inputs: ['In'] },
  { key: 'NODE_MODIFIER_ADD', label: 'Add', group: 'Modifier', inputs: ['A', 'B', 'C?', 'D?'] },
  { key: 'NODE_MODIFIER_SUBTRACT', label: 'Subtract', group: 'Modifier', inputs: ['A', 'B'], help: 'A - B' },
  { key: 'NODE_MODIFIER_MULTIPLY', label: 'Multiply', group: 'Modifier', inputs: ['A', 'B', 'C?', 'D?'] },
  { key: 'NODE_MODIFIER_DIVIDE', label: 'Divide', group: 'Modifier', inputs: ['A', 'B'], help: 'A / B (0 if B is 0)' },
  { key: 'NODE_MODIFIER_MIN', label: 'Min', group: 'Modifier', inputs: ['A', 'B'] },
  { key: 'NODE_MODIFIER_MAX', label: 'Max', group: 'Modifier', inputs: ['A', 'B'] },
  { key: 'NODE_MODIFIER_CLAMP', label: 'Clamp', group: 'Modifier', inputs: ['In'], params: ['Min', 'Max'] },
  // NOTE: Remap is left out on purpose, it reads 5 inputs but a node can only
  //       hold MAX_BEHAVIOUR_INPUTS (4) so it always outputs 0
  { key: 'NODE_MODIFIER_CURVE', label: 'Curve', group: 'Modifier', inputs: ['In'], params: ['Power'],
    help: 'In (clamped 0-1) to the power of Power' },
  { key: 'NODE_MODIFIER_SMOOTHSTEP', label: 'Smoothstep', group: 'Modifier', inputs: ['In'], params: ['Edge 0', 'Edge 1'] },
  { key: 'NODE_MODIFIER_SIN', label: 'Sin', group: 'Modifier', inputs: ['In'] },
  { key: 'NODE_MODIFIER_COS', label: 'Cos', group: 'Modifier', inputs: ['In'] },
  { key: 'NODE_MODIFIER_THRESHOLD', label: 'Threshold', group: 'Modifier', inputs: ['In'], params: ['Above'],
    help: '1 when In is above the threshold, otherwise 0' },
  { key: 'NODE_MODIFIER_GREATER', label: 'Greater', group: 'Modifier', inputs: ['A', 'B'], help: '1 when A > B' },
  { key: 'NODE_MODIFIER_LESS', label: 'Less', group: 'Modifier', inputs: ['A', 'B'], help: '1 when A < B' },
  { key: 'NODE_MODIFIER_LERP', label: 'Lerp', group: 'Modifier', inputs: ['A', 'B', 'T'], help: 'A to B by T (0-1)' },
  { key: 'NODE_MODIFIER_SELECT', label: 'Select', group: 'Modifier', inputs: ['If', 'Then', 'Else'],
    help: 'Then when If > 0.5, otherwise Else' },
  // outputs, each turns its input into an amount: clamp((In - Start) * Gain)
  // times the optional Scale input
  { key: 'NODE_FUNCTIONAL_MODE_BLEND', label: 'Blend next mode', group: 'Output', inputs: ['In', 'Scale?'],
    params: ['Start', 'Gain'], help: 'Fades into the next mode by the amount' },
  { key: 'NODE_FUNCTIONAL_MODE_ADD', label: 'Mix next mode', group: 'Output', inputs: ['In', 'Scale?'],
    params: ['Start', 'Gain'], help: 'Tints the leds with the next mode by the amount' },
  { key: 'NODE_FUNCTIONAL_BRIGHTNESS_SHIFT', label: 'Brightness', group: 'Output', inputs: ['In', 'Scale?'],
    params: ['Start', 'Gain'], help: 'Scales the brightness by the amount' },
  { key: 'NODE_FUNCTIONAL_COLOR_SHIFT', label: 'Color shift', group: 'Output', inputs: ['In', 'Scale?'],
    params: ['Start', 'Gain'], help: 'Shifts the colors by the amount' },
  { key: 'NODE_FUNCTIONAL_PATTERN_SHIFT', label: 'Swap leds', group: 'Output', inputs: ['In', 'Scale?'],
    params: ['Start', 'Gain'], help: 'Rotates which led shows what by the amount' },
];
const NODE_TYPE_BY_KEY = Object.fromEntries(NODE_TYPES.map(t => [t.key, t]));

// a node is { type: key, p1, p2, inputs: [index of an earlier node, ...] }
const node = (type, p1 = 0, p2 = 1, inputs = []) => ({ type, p1, p2, inputs });

const BEHAVIOUR_PRESETS = {
  none: { label: 'None', nodes: [] },
  shakeBlend: {
    label: 'Shake to blend into the next mode',
    nodes: [
      node('NODE_INPUT_ACCEL_FILTERED'),
      node('NODE_FUNCTIONAL_MODE_BLEND', 0.02, 3, [0]),
    ],
  },
  shakeSnap: {
    label: 'Snap to the next mode while shaking',
    nodes: [
      node('NODE_INPUT_ACCEL_FILTERED'),
      node('NODE_MODIFIER_THRESHOLD', 0.12, 1, [0]),
      node('NODE_FUNCTIONAL_MODE_BLEND', 0, 1, [1]),
    ],
  },
  shakeBright: {
    label: 'Dim when still, bright when moving',
    nodes: [
      node('NODE_INPUT_CONSTANT', 0.15),
      node('NODE_INPUT_ACCEL_FILTERED'),
      node('NODE_INPUT_CONSTANT', 4),
      node('NODE_MODIFIER_MULTIPLY', 0, 1, [1, 2]),
      node('NODE_MODIFIER_ADD', 0, 1, [0, 3]),
      node('NODE_FUNCTIONAL_BRIGHTNESS_SHIFT', 0, 1, [4]),
    ],
  },
  tiltBlend: {
    label: 'Tilt to blend into the next mode',
    nodes: [
      node('NODE_INPUT_ACCEL_TILT'),
      node('NODE_FUNCTIONAL_MODE_BLEND', 0.1, 1.4, [0]),
    ],
  },
  tiltSwap: {
    label: 'Roll over to swap the leds',
    nodes: [
      node('NODE_INPUT_ACCEL_ROLL'),
      node('NODE_MODIFIER_ABS', 0, 1, [0]),
      node('NODE_FUNCTIONAL_PATTERN_SHIFT', 1.2, 1, [1]),
    ],
  },
  breathe: {
    label: 'Breathe (no motion needed)',
    nodes: [
      node('NODE_INPUT_TIME'),
      node('NODE_INPUT_CONSTANT', 0.003),
      node('NODE_MODIFIER_MULTIPLY', 0, 1, [0, 1]),
      node('NODE_MODIFIER_SIN', 0, 1, [2]),
      node('NODE_FUNCTIONAL_BRIGHTNESS_SHIFT', -1, 0.5, [3]),
    ],
  },
};

const STORAGE_KEY = 'axonBehaviours';
const MAX_NODES = 32;
const MAX_INPUTS = 4;

export default class AxonPanel extends Panel {
  constructor(editor) {
    const presetOptions = Object.entries(BEHAVIOUR_PRESETS)
      .map(([key, p]) => `<option value="${key}">${p.label}</option>`).join('');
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
      <div class="axon-section-title">Behaviours</div>
      <div class="axon-behaviour-bar">
        <select id="axonPreset" title="Start from a preset">
          <option value="" disabled selected>Presets...</option>
          ${presetOptions}
        </select>
        <button id="axonAddNode" class="axon-button" title="Add a node"><i class="fa-solid fa-plus"></i> Node</button>
      </div>
      <div id="axonNodeList" class="axon-node-list"></div>
      <div id="axonNodeHelp" class="axon-node-help"></div>
      <button id="axonSend" class="axon-button axon-send" title="Send the behaviours to the connected Axon">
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
    this._loadNodes();
    this._bindMotion();

    this.panel.querySelector('#axonPreset').addEventListener('change', (e) => {
      const preset = BEHAVIOUR_PRESETS[e.target.value];
      e.target.selectedIndex = 0;
      if (!preset) return;
      this.nodes = structuredClone(preset.nodes);
      this._nodesChanged();
    });
    this.panel.querySelector('#axonAddNode').addEventListener('click', () => {
      if (this.nodes.length >= MAX_NODES) {
        Notification.failure(`The Axon holds at most ${MAX_NODES} nodes`);
        return;
      }
      this.nodes.push(node('NODE_INPUT_ACCEL_FILTERED'));
      this._nodesChanged();
    });
    this.panel.querySelector('#axonSend').addEventListener('click', () => this.sendToDevice(true));

    this.renderNodes();
    this._updateActive(this.editor.devicePanel?.selectedDevice);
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
    return deviceName === 'Axon';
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
    }
    this._rafId = requestAnimationFrame(this._frame);
  }

  // ------------------------------------------------------------- behaviours

  _loadNodes() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (Array.isArray(saved)) {
        this.nodes = this._sanitize(saved);
        return;
      }
    } catch (e) {
      // bad saved data, start from the default
    }
    this.nodes = structuredClone(BEHAVIOUR_PRESETS.shakeBlend.nodes);
  }

  // only known types, and inputs that point at earlier nodes so the graph
  // can't loop (a loop would recurse forever in the engine)
  _sanitize(nodes) {
    return nodes.slice(0, MAX_NODES).filter(n => n && NODE_TYPE_BY_KEY[n.type]).map((n, i) => ({
      type: n.type,
      p1: Number.isFinite(+n.p1) ? +n.p1 : 0,
      p2: Number.isFinite(+n.p2) ? +n.p2 : 1,
      inputs: (Array.isArray(n.inputs) ? n.inputs : [])
        .map(Number).filter(j => Number.isInteger(j) && j >= 0 && j < i).slice(0, MAX_INPUTS),
    }));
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
      if (ok) Notification.success('Sent behaviours to the Axon');
      else Notification.failure('Failed to send behaviours');
    }
  }

  // --------------------------------------------------------------- node list

  _nodeName(i) {
    return `#${i + 1} ${NODE_TYPE_BY_KEY[this.nodes[i].type].label}`;
  }

  renderNodes() {
    const list = this.panel.querySelector('#axonNodeList');
    list.innerHTML = '';
    if (!this.nodes.length) {
      list.innerHTML = '<div class="axon-empty">No behaviours, the modes play as they are. Pick a preset or add a node.</div>';
      return;
    }
    const groups = ['Input', 'Modifier', 'Output'];
    const typeOptions = groups.map(g => `<optgroup label="${g}s">${NODE_TYPES.filter(t => t.group === g)
      .map(t => `<option value="${t.key}">${t.label}</option>`).join('')}</optgroup>`).join('');

    this.nodes.forEach((n, i) => {
      const type = NODE_TYPE_BY_KEY[n.type];
      const row = document.createElement('div');
      row.className = `axon-node axon-kind-${type.group.toLowerCase()}`;
      row.innerHTML = `
        <div class="axon-node-head">
          <span class="axon-node-index">#${i + 1}</span>
          <select class="axon-node-type">${typeOptions}</select>
          <button class="axon-node-delete" title="Remove this node"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="axon-node-body"></div>
      `;
      const typeSelect = row.querySelector('.axon-node-type');
      typeSelect.value = n.type;
      typeSelect.addEventListener('change', () => {
        n.type = typeSelect.value;
        const t = NODE_TYPE_BY_KEY[n.type];
        n.inputs = n.inputs.slice(0, t.inputs.length);
        this._nodesChanged();
      });
      typeSelect.addEventListener('focus', () => this._showHelp(n.type));
      row.addEventListener('mouseenter', () => this._showHelp(n.type));
      row.querySelector('.axon-node-delete').addEventListener('click', () => this._deleteNode(i));

      const body = row.querySelector('.axon-node-body');
      // input slots, each picks an earlier node
      type.inputs.forEach((slot, s) => {
        const optional = slot.endsWith('?');
        const label = slot.replace('?', '');
        const wrap = document.createElement('label');
        wrap.className = 'axon-node-field';
        const options = [`<option value="">${optional ? '(none)' : '(pick)'}</option>`]
          .concat(this.nodes.slice(0, i).map((_, j) => `<option value="${j}">${this._nodeName(j)}</option>`));
        wrap.innerHTML = `<span>${label}</span><select class="axon-node-input">${options.join('')}</select>`;
        const sel = wrap.querySelector('select');
        sel.value = n.inputs[s] !== undefined ? String(n.inputs[s]) : '';
        if (i === 0) sel.disabled = true;
        sel.addEventListener('change', () => {
          const inputs = type.inputs.map((_, k) => n.inputs[k]);
          inputs[s] = sel.value === '' ? undefined : parseInt(sel.value);
          // the engine fills slots in order, so drop gaps
          n.inputs = inputs.filter(v => v !== undefined);
          this._nodesChanged();
        });
        body.appendChild(wrap);
      });
      // params
      (type.params || []).forEach((label, p) => {
        const key = p === 0 ? 'p1' : 'p2';
        const wrap = document.createElement('label');
        wrap.className = 'axon-node-field';
        wrap.innerHTML = `<span>${label}</span><input type="number" step="0.01" class="axon-node-param">`;
        const input = wrap.querySelector('input');
        input.value = n[key];
        input.addEventListener('change', () => {
          const v = parseFloat(input.value);
          n[key] = Number.isFinite(v) ? v : 0;
          input.value = n[key];
          this._nodesChanged(false);
        });
        body.appendChild(wrap);
      });
      const missing = type.inputs.filter(s => !s.endsWith('?')).length > n.inputs.length;
      if (missing) row.classList.add('axon-node-incomplete');
      list.appendChild(row);
    });
  }

  _deleteNode(index) {
    this.nodes.splice(index, 1);
    // drop links to the removed node and renumber the ones after it
    this.nodes.forEach(n => {
      n.inputs = n.inputs.filter(j => j !== index).map(j => (j > index ? j - 1 : j));
    });
    this._nodesChanged();
  }

  _showHelp(typeKey) {
    const t = NODE_TYPE_BY_KEY[typeKey];
    const help = this.panel.querySelector('#axonNodeHelp');
    let text = t.help || '';
    if (t.group === 'Output') {
      text += '. Amount = (In - Start) × Gain, kept within 0 to 1, times Scale if connected';
    }
    help.textContent = text ? `${t.label}: ${text}` : '';
  }
}
