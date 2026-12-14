import Panel from './Panel.js';
import { wikiUrl } from './wiki-url.js';

export default class AnimationPanel extends Panel {
  constructor(editor) {
    const controls = [
      {
        id: 'tickRate',
        type: 'range',
        min: 1,
        max: 30,
        default: 3,
        label: 'Speed',
        update: value => editor.lightshow.tickRate = value,
      },
      {
        id: 'trailSize',
        type: 'range',
        min: 1,
        max: 300,
        default: 100,
        label: 'Trail',
        update: value => editor.lightshow.trailSize = value,
      },
      {
        id: 'dotSize',
        type: 'range',
        min: 5,
        max: 50,
        default: 25,
        label: 'Size',
        update: value => editor.lightshow.dotSize = value,
      },
      {
        id: 'blurFac',
        type: 'range',
        min: 1,
        max: 10,
        default: 5,
        label: 'Blur',
        update: value => editor.lightshow.blurFac = value,
      },
      {
        id: 'circleRadius',
        type: 'range',
        min: 0,
        max: 600,
        default: 400,
        label: 'Radius',
        update: value => editor.lightshow.circleRadius = value,
      },
      {
        id: 'spread',
        type: 'range',
        min: 0,
        max: 100,
        default: 55,
        label: 'Spread',
        update: value => editor.lightshow.spread = parseInt(value),
      },
      {
        // only shown for the orbit shape: extra spin on top of the default,
        // all the way left is the default look (no extra spin)
        id: 'orbitSpin',
        type: 'range',
        min: 0,
        max: 30,
        default: 0,
        label: 'Spin',
        update: value => editor.lightshow.setOrbitSpin(-(1 + parseInt(value) / 10)),
      },
    ];

    const content = `
      <div class="animation-buttons-container">
        <button class="animation-button" id="renderCircleButton" title="Circle">
          <i class="fa fa-circle"></i>
        </button>
        <button class="animation-button" id="renderInfinityButton" title="Infinity">
          <i class="fa fa-infinity"></i>
        </button>
        <button class="animation-button" id="renderHeartButton" title="Heart">
          <i class="fa fa-heart"></i>
        </button>
        <button class="animation-button" id="renderBoxButton" title="Box">
          <i class="fa fa-square"></i>
        </button>
        <button class="animation-button" id="renderOrbitButton" title="Orbit">
          <i class="fa-solid fa-satellite"></i>
        </button>
        <button class="animation-button" id="renderHorizontalButton" title="Horizontal Line">
          <i class="fa-solid fa-arrows-left-right"></i>
        </button>
        <button class="animation-button" id="renderVerticalButton" title="Vertical Line">
          <i class="fa-solid fa-arrows-up-down"></i>
        </button>
      </div>
      <!-- TODO: make this dropdown visible? -->
      <div id="animationPresetsContainer" style="display:none;">
        <label for="animationPresets">Presets:</label>
        <select id="animationPresets">
          <option value="default">Default</option>
          <option value="orbit">Orbit</option>
          <option value="handle">Handle</option>
          <option value="gloves">Gloves</option>
          <option value="chromadeck">Chromadeck</option>
          <option value="spark">Spark</option>
          <option value="duo">Duo</option>
          <option value="infinity">Infinity</option>
        </select>
      </div>
      <div id="animationControls">
        ${AnimationPanel.generateControlsContent(controls)}
      </div>
    `;

    super(editor, 'animationPanel', content, 'Animation');

    this.editor = editor;
    this.wikiUrl = wikiUrl('/lightshow-lol/control-panels/animation');
    this.lightshow = editor.lightshow;
    this.controls = controls;
    this.isVisible = true;
  }

  static generateControlsContent(controls) {
    return controls.map(control => `
      <div id="${control.id}_div">
        <div class="animation-slider-wrapper">
          <input 
            class="animation-slider"
            type="${control.type}" 
            id="${control.id}" 
            min="${control.min}" 
            max="${control.max}" 
            value="${control.default}">
        </div>
        <label for="${control.id}">${control.label}</label>
      </div>
    `).join('');
  }

  applyPreset(presetName) {
    const preset = presetName.toLowerCase();
    console.log("Applying preset: " + preset);
    const presets = {
      default: { tickRate: 3, trailSize: 100, dotSize: 25, blurFac: 5, circleRadius: 400, spread: 20 },
      none: { tickRate: 3, trailSize: 100, dotSize: 25, blurFac: 5, circleRadius: 400, spread: 20 },
      orbit: { tickRate: 10, trailSize: 100, dotSize: 8, blurFac: 2, circleRadius: 60, spread: 15 },
      handle: { tickRate: 10, trailSize: 200, dotSize: 20, blurFac: 3, circleRadius: 250, spread: 80 },
      gloves: { tickRate: 10, trailSize: 150, dotSize: 20, blurFac: 3, circleRadius: 100, spread: 40 },
      chromadeck: { tickRate: 10, trailSize: 100, dotSize: 10, blurFac: 3, circleRadius: 60, spread: 20 },
      spark: { tickRate: 10, trailSize: 180, dotSize: 16, blurFac: 3, circleRadius: 80, spread: 60 },
      infinity: { tickRate: 15, trailSize: 250, dotSize: 5, blurFac: 3, circleRadius: 300, spread: 15 },
      duo: { tickRate: 10, trailSize: 200, dotSize: 20, blurFac: 3, circleRadius: 250, spread: 80 },
      duoeditor: { tickRate: 1, trailSize: 300, dotSize: 30, blurFac: 3, circleRadius: 200, spread: 100 },
    };

    // the Infinity is a spinning ball, show it with the orbit shape
    if (preset === 'infinity' && this.lightshow.currentShape !== 'orbit') {
      this.lightshow.setShape('orbit');
      this.updateShapeControls();
    }

    if (presets[preset]) {
      Object.entries(presets[preset]).forEach(([id, value]) => {
        const control = this.controls.find(c => c.id === id);
        if (control) {
          const element = this.panel.querySelector(`#${id}`);
          element.value = value;
          control.update(value);
          const min = parseFloat(element.min);
          const max = parseFloat(element.max);
          const percent = ((parseFloat(value) - min) / (max - min)) * 100;
          element.style.setProperty('--slider-fill', `${percent}%`);
        }
      });
    }
  }

  initialize() {
    const panelElement = document.getElementById('animationPanel');

    // Attach event listeners to controls
    this.controls.forEach(control => {
      const element = this.panel.querySelector(`#${control.id}`);
      if (!element) return;

      const getRect = () => element.getBoundingClientRect();

      const updateValue = (clientX) => {
        const rect = getRect();
        const min = parseFloat(element.min);
        const max = parseFloat(element.max);
        const val = Math.round(((clientX - rect.left) / rect.width) * (max - min) + min);
        element.value = Math.max(min, Math.min(max, val));
      };

      const updateFill = () => {
        const min = parseFloat(element.min);
        const max = parseFloat(element.max);
        const percent = ((parseFloat(element.value) - min) / (max - min)) * 100;
        element.style.setProperty('--slider-fill', `${percent}%`);
      };

      const commitValue = () => {
        control.update(element.value);
        updateFill();
      };

      let dragActive = false;

      const onDragEnd = () => {
        if (!dragActive) return;
        dragActive = false;
        document.removeEventListener('mousemove', onDragMove);
        document.removeEventListener('mouseup', onDragEnd);
      };

      const onDragMove = (e) => {
        if (!dragActive) return;
        e.preventDefault();
        updateValue(e.clientX);
        commitValue();
      };

      element.addEventListener('mousedown', (e) => {
        e.preventDefault();
        updateValue(e.clientX);
        commitValue();
        dragActive = true;
        document.addEventListener('mousemove', onDragMove);
        document.addEventListener('mouseup', onDragEnd);
      });

      element.addEventListener('input', () => {
        if (dragActive) return;
        commitValue();
      });

      element.addEventListener('change', () => {
        if (dragActive) return;
        commitValue();
      });
    });

    // Set initial fill values
    this.controls.forEach(control => {
      const element = this.panel.querySelector(`#${control.id}`);
      if (!element) return;
      const min = parseFloat(element.min);
      const max = parseFloat(element.max);
      const percent = ((parseFloat(element.value) - min) / (max - min)) * 100;
      element.style.setProperty('--slider-fill', `${percent}%`);
    });

    // Attach event listener to preset dropdown
    const presetDropdown = this.panel.querySelector('#animationPresets');
    presetDropdown.addEventListener('change', (event) => {
      this.applyPreset(event.target.value);
    });

    document.addEventListener('deviceChange', this.handleDeviceEvent.bind(this));

    // Attach event listeners to shape buttons
    this.attachShapeButtonListeners();

    // hide the spread slider
    this.toggleSpreadSlider(false);

    // highlight the current shape, the spin slider only applies to orbit
    this.updateShapeControls();
  }

  // called whenever the shape changes: highlights the shape's button and
  // shows the spin slider for the orbit shape
  updateShapeControls() {
    const spinDiv = document.getElementById('orbitSpin_div');
    if (spinDiv) {
      spinDiv.style.display = (this.lightshow.currentShape === 'orbit') ? '' : 'none';
    }
    this.panel.querySelectorAll('.animation-button[data-shape]').forEach(button => {
      button.classList.toggle('selected', button.dataset.shape === this.lightshow.currentShape);
    });
  }

  applyMobileLayout() {
    const tabContainer = document.querySelector('.mobile-panel-content');
    if (!tabContainer) return;

    // Append the panel to the mobile panel container
    tabContainer.appendChild(this.panel);

    // Remove unnecessary borders and set transparent background
    this.panel.style.border = 'none';
    this.panel.style.backgroundColor = 'transparent';

    // Calculate the available height for the panel
    const viewportHeight = window.innerHeight;
    const tabContainerRect = tabContainer.getBoundingClientRect();
    const availableHeight = viewportHeight - tabContainerRect.top;

    // Set the panel height to fit the remaining space
    this.panel.style.height = `${availableHeight}px`;

    // Adjust the height of the content area
    const buttonsContainer = this.panel.querySelector('.animation-buttons-container');
    const buttonsHeight = buttonsContainer ? buttonsContainer.offsetHeight : 0;

    const controls = this.panel.querySelector('#animationControls');
    const controlsHeight = availableHeight - buttonsHeight - 20; // Adjust for padding/margins
    controls.style.flex = '1';
    controls.style.height = `${controlsHeight}px`;
    controls.style.overflowY = 'auto'; // Scrollable if necessary
    controls.style.paddingBottom = '10px'; // Fix bottom spacing issue
  }

  showSpreadSlider() {
    const spreadDiv = document.getElementById('spread_div');
    if (spreadDiv && spreadDiv.style.display === 'none') {
      this.toggleSpreadSlider();
    }
  }

  hideSpreadSlider() {
    const spreadDiv = document.getElementById('spread_div');
    if (spreadDiv.style.display !== 'none') {
      this.toggleSpreadSlider();
    }
  }

  toggleSpreadSlider(propagate = true) {
    const animationPanel = document.getElementById('animationPanel');
    const spreadDiv = document.getElementById('spread_div');

    const isHidden = (spreadDiv.style.display === 'none');

    if (isHidden) {
      spreadDiv.style.display = '';
    } else {
      spreadDiv.style.display = 'none';
    }

    const element = this.panel.querySelector('#spread');
    const control = this.controls.find(c => c.id === 'spread');
    control.update(element.value);
  }

  attachShapeButtonListeners() {
    const shapes = [
      { id: 'renderCircleButton', shape: 'circle', label: 'Circle' },
      { id: 'renderInfinityButton', shape: 'figure8', label: 'Infinity' },
      { id: 'renderHeartButton', shape: 'heart', label: 'Heart' },
      { id: 'renderBoxButton', shape: 'box', label: 'Box' },
      { id: 'renderOrbitButton', shape: 'orbit', label: 'Orbit' },
      { id: 'renderHorizontalButton', shape: 'horizontal', label: 'Horizontal' },
      { id: 'renderVerticalButton', shape: 'vertical', label: 'Vertical' },
    ];

    shapes.forEach(({ id, shape, label }) => {
      const button = this.panel.querySelector(`#${id}`);
      button.dataset.shape = shape;
      button.addEventListener('click', () => {
        this.lightshow.setShape(shape);
        this.lightshow.angle = 0; // Reset angle
        this.updateShapeControls();
      });
    });
  }

  async onDeviceConnect(deviceName) {
    // display the spread slider
    this.showSpreadSlider();
    this.applyPreset(deviceName);
  }

  async onDeviceDisconnect(deviceName) {
    // nothing yet
  }

  async onDeviceSelected(deviceName) {
    // nothing yet
    if (deviceName === 'None') {
      this.hideSpreadSlider();
    } else {
      this.showSpreadSlider();
    }
    this.applyPreset(deviceName);
  }
}

