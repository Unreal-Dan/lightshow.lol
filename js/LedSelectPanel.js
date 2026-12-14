import Panel from './Panel.js';
import Modal from './Modal.js';
import Notification from './Notification.js';
import { wikiUrl } from './wiki-url.js';

export default class LedSelectPanel extends Panel {
  constructor(editor) {
    const content = `
      <div id="ledSelectSection">
        <div id="ledControls">
          <button id="selectAllLeds" class="led-select-button" title="Select All">All</button>
          <button id="selectNoneLeds" class="led-select-button" title="Select None">None</button>
          <button id="invertLeds" class="led-select-button" title="Invert Selection">Invert</button>
          <button id="evenLeds" class="led-select-button" title="Select Even">Evens</button>
          <button id="oddLeds" class="led-select-button" title="Select Odd">Odds</button>
        </div>
      </div>
      <fieldset id="ledsFieldset">
        <div id="ledLegend" class="led-legend">
          <div class="legend-item">
            <div class="legend-circle main-selected"></div>
            <span>Source</span>
          </div>
          <div class="legend-item">
            <div class="legend-circle selected"></div>
            <span>Selected</span>
          </div>
          <div class="legend-item">
            <div class="legend-circle unselected"></div>
            <span>Unselected</span>
          </div>
        </div>
        <div class="flex-container">
          <div id="deviceImageContainer">
            <!-- Device image and LED indicators will be dynamically added here -->
          </div>
        </div>
      </fieldset>
      <!-- the hidden select holds the selection state, the view below draws it -->
      <select id="ledList" class="hidden" size="6" multiple></select>
      <div id="ledListView" class="led-list-view" role="listbox" aria-multiselectable="true"></div>
      <button id="toggleLedList" class="icon-button" title="Show/Hide LED List">
        <i class="fa-solid fa-chevron-up"></i>
      </button>
    `;
    super(editor, 'ledSelectPanel', content, editor.detectMobile() ? 'LEDs' : 'LED Selection');
    this.editor = editor;
    this.wikiUrl = wikiUrl('/lightshow-lol/control-panels/led-selection');
    this.isDuoMode = false;
  }

  initialize() {
    // Event listeners for LED list and controls
    const ledListView = document.getElementById('ledListView');
    ledListView.addEventListener('mousedown', (e) => this.onLedListMouseDown(e));
    document.addEventListener('mousemove', (e) => this.onLedListMouseMove(e));
    document.addEventListener('mouseup', (e) => this.onLedListMouseUp(e));
    window.addEventListener('blur', () => this._endLedListDrag());

    document.getElementById('selectAllLeds').addEventListener('click', () => this.selectAllLeds());
    document.getElementById('selectNoneLeds').addEventListener('click', () => this.selectNoneLeds());
    document.getElementById('invertLeds').addEventListener('click', () => this.invertLeds());
    document.getElementById('evenLeds').addEventListener('click', () => this.evenLeds());
    document.getElementById('oddLeds').addEventListener('click', () => this.oddLeds());
    //document.getElementById('randomLeds').addEventListener('click', () => this.randomLeds());
    document.getElementById('toggleLedList').addEventListener('click', () => this.toggleLedList());

    const deviceImageContainer = document.getElementById('deviceImageContainer');
    const ledsFieldset = document.getElementById('ledsFieldset');
    ledsFieldset.addEventListener('mousedown', (event) => this.onMouseDown(event));
    document.addEventListener('mousemove', (event) => this.onMouseMove(event));
    document.addEventListener('mouseup', (event) => this.onMouseUp(event));
    window.addEventListener('blur', () => this._cancelDrag());
    ledsFieldset.addEventListener('touchstart', (event) => this.onTouchStart(event), { passive: true });
    ledsFieldset.addEventListener('touchmove', (event) => this.onTouchMove(event), { passive: true });
    ledsFieldset.addEventListener('touchend', (event) => this.onTouchEnd(event));


    // Listen to pattern changes to refresh LED indicators as needed
    document.addEventListener('patternChange', (event) => {
      console.log(`${this.panel.title} Handling: [${event.type}]`);
      this.handlePatternChange();
    });

    document.addEventListener('modeChange', (event) => {
      console.log(`${this.panel.title} Handling: [${event.type}]`);
      //this.selectAllLeds();
      //this.updateLedIndicators();
      this.refreshLedList();
    });

    // refresh so the led list is populated
    this.refreshLedList();

    if (!this.editor.detectMobile()) {
      this.showNoDeviceMessage();
    }

    // Reposition LED indicators when the container resizes (e.g. dock resize)
    this._resizeObserver = new ResizeObserver(() => {
      this.refreshLedPositions();
    });
    this._resizeObserver.observe(deviceImageContainer);
  }

  // ── custom led list interaction ──
  // behaves like a native multi-select listbox: click selects one, drag
  // selects a range, shift extends from the anchor, ctrl toggles (and ctrl
  // drag paints that state over a range). Like the device picture, clicking
  // a led that is already part of a multi selection makes it the source.

  _ledListOptions() {
    const ledList = document.getElementById('ledList');
    return ledList ? Array.from(ledList.options) : [];
  }

  // the row index under a client y position, clamped to the list
  _ledListIndexAt(clientY) {
    const view = document.getElementById('ledListView');
    const rows = view ? view.querySelectorAll('.led-list-row') : [];
    if (!rows.length) return -1;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect();
      if (clientY < r.bottom) return i;
    }
    return rows.length - 1;
  }

  // select base + the range between the anchor and idx
  _applyLedListRange(idx) {
    const drag = this._ledListDrag;
    const options = this._ledListOptions();
    const lo = Math.min(drag.anchor, idx);
    const hi = Math.max(drag.anchor, idx);
    options.forEach((o, i) => {
      o.selected = (i >= lo && i <= hi) ? drag.rangeState : drag.base[i];
    });
  }

  _commitLedListSelection(mainLed = undefined) {
    if (mainLed !== undefined) {
      this.mainSelectedLed = mainLed;
    }
    this.handleLedSelectionChange();
  }

  onLedListMouseDown(e) {
    if (e.button !== 0) return;
    const row = e.target.closest('.led-list-row');
    if (!row) return;
    e.preventDefault();
    const options = this._ledListOptions();
    const idx = Number(row.dataset.index);
    const option = options[idx];
    if (!option) return;
    const isCtrl = e.ctrlKey || e.metaKey;
    const isShift = e.shiftKey;
    const selected = options.map(o => o.selected);
    const numSelected = selected.filter(Boolean).length;

    if (isShift) {
      // extend from the anchor, ctrl+shift adds the range to the selection
      const anchor = this._lastLedListClickIdx ?? idx;
      this._ledListDrag = {
        anchor,
        base: isCtrl ? selected : options.map(() => false),
        rangeState: true,
        startIdx: idx,
        moved: false,
      };
      this._applyLedListRange(idx);
      // keep the source when it is still selected, otherwise use the anchor
      const keep = this.mainSelectedLed !== null && options.some(o => o.selected && o.value === String(this.mainSelectedLed));
      this._commitLedListSelection(keep ? this.mainSelectedLed : options[anchor].value);
      return;
    }

    if (isCtrl) {
      // toggle this one; dragging paints the same state over the range
      const rangeState = !option.selected;
      this._ledListDrag = { anchor: idx, base: selected, rangeState, startIdx: idx, moved: false };
      this._lastLedListClickIdx = idx;
      this._applyLedListRange(idx);
      // a newly added led becomes the source, like on the device picture
      this._commitLedListSelection(rangeState ? option.value : undefined);
      return;
    }

    this._lastLedListClickIdx = idx;
    if (option.selected && numSelected > 1) {
      // clicking inside a multi selection: decide on mouseup, a click makes
      // it the source (or, on the source, selects only it), a drag reselects
      this._ledListDrag = {
        anchor: idx, base: options.map(() => false), rangeState: true,
        startIdx: idx, moved: false, pendingSource: option.value,
      };
      return;
    }
    this._ledListDrag = { anchor: idx, base: options.map(() => false), rangeState: true, startIdx: idx, moved: false };
    this._applyLedListRange(idx);
    this._commitLedListSelection(option.value);
  }

  onLedListMouseMove(e) {
    const drag = this._ledListDrag;
    if (!drag) return;
    if (!(e.buttons & 1)) {
      this._endLedListDrag();
      return;
    }
    const view = document.getElementById('ledListView');
    // scroll when dragging past the top or bottom of the list
    const vr = view.getBoundingClientRect();
    if (e.clientY < vr.top + 6) view.scrollTop -= 8;
    else if (e.clientY > vr.bottom - 6) view.scrollTop += 8;
    const idx = this._ledListIndexAt(e.clientY);
    if (idx < 0 || (idx === drag.lastIdx)) return;
    if (!drag.moved && idx === drag.startIdx) return;
    drag.moved = true;
    drag.lastIdx = idx;
    this._applyLedListRange(idx);
    // a fresh drag selection sources from where it started
    const anchorValue = this._ledListOptions()[drag.anchor]?.value;
    const keepSource = drag.base.some(Boolean) && this._ledListOptions().some(o => o.selected && o.value === String(this.mainSelectedLed));
    this._commitLedListSelection(keepSource ? undefined : anchorValue);
  }

  onLedListMouseUp(e) {
    const drag = this._ledListDrag;
    if (!drag) return;
    if (!drag.moved && drag.pendingSource !== undefined) {
      if (String(this.mainSelectedLed) === drag.pendingSource) {
        // clicking the source again selects only it
        this._ledListOptions().forEach(o => { o.selected = (o.value === drag.pendingSource); });
      }
      this._commitLedListSelection(drag.pendingSource);
    }
    this._endLedListDrag();
  }

  _endLedListDrag() {
    this._ledListDrag = null;
  }

  toggleLedList() {
    const ledListView = document.getElementById('ledListView');
    const toggleButton = document.getElementById('toggleLedList');

    const isHidden = ledListView.classList.toggle('hidden');
    if (!isHidden) {
      this.renderLedListView();
    }
    const icon = toggleButton.querySelector('i');

    if (isHidden) {
      icon.classList.remove('fa-chevron-up');
      icon.classList.add('fa-chevron-down');
    } else {
      icon.classList.remove('fa-chevron-down');
      icon.classList.add('fa-chevron-up');
    }
  }

  async toggleAltImage() {
    if (this.selectedDevice === 'Chromadeck') {
      this.isDuoMode = !this.isDuoMode;
      this.editor.lightshow.setChromadeckDuoMode(this.isDuoMode);
      if (this.isDuoMode) {
        this.editor.animationPanel.applyPreset('duo');
      } else {
        this.editor.animationPanel.applyPreset('chromadeck');
      }
      await this.renderLedIndicators(this.selectedDevice);
      this.refreshLedList();
      this.selectAllLeds(false);
      this.editor.demoModeOnDevice();
    } else {
      this.isAlt = !this.isAlt;
      await this.renderLedIndicators(this.selectedDevice);
    }
  }

  useAltImage() {
    return this.selectedDevice === 'Spark' && this.isAlt;
  }

  async updateSelectedDevice(device) {
    this.selectedDevice = device;
    if (device === 'None') {
      this.showNoDeviceMessage();
      return;
    }
    // Reset duo mode when switching away from Chromadeck
    if (this.isDuoMode && device !== 'Chromadeck') {
      this.isDuoMode = false;
      this.editor.lightshow.setChromadeckDuoMode(false);
    }
    // render the led indicators for this device
    await this.renderLedIndicators(device);
    // refresh the led list
    this.refreshLedList();
    // select all of the leds but don't propagate this update
    this.selectAllLeds(false);
  }

  show() {
    if (this.editor.detectMobile() && this.selectedDevice && this.selectedDevice !== 'None') {
      this.renderLedIndicators(this.selectedDevice);
    }
    super.show();
  }

  async getLedPositions(deviceName) {
    try {
      const cacheBuster = '?v=' + new Date().getTime();
      const response = await fetch(`public/data/${deviceName.toLowerCase()}-led-positions.json${cacheBuster}`);
      const data = await response.json();
      return data;
    } catch (error) {
      console.error(`Error loading LED positions for ${deviceName}:`, error);
      return { points: [], original_width: 1, original_height: 1 };
    }
  }

  showNoDeviceMessage() {
    const deviceImageContainer = document.getElementById('deviceImageContainer');
    if (!deviceImageContainer) return;

    // Clear existing content
    deviceImageContainer.innerHTML = '';

    const msg = document.createElement('div');
    msg.className = 'no-device-message';
    msg.textContent = 'Select a device to select LEDs';
    deviceImageContainer.appendChild(msg);

    // Hide device-specific UI (but keep deviceImageContainer visible inside fieldset)
    const ledLegend = document.getElementById('ledLegend');
    if (ledLegend) ledLegend.style.display = 'none';
    const ledControls = document.getElementById('ledControls');
    if (ledControls) ledControls.style.display = 'none';
    const toggleLedList = document.getElementById('toggleLedList');
    if (toggleLedList) toggleLedList.style.display = 'none';
  }

  async renderLedIndicators(deviceName = null) {
    const deviceImageContainer = document.getElementById('deviceImageContainer');
    if (!deviceImageContainer) {
      return;
    }
    if (!deviceName || deviceName === 'None') {
      this.showNoDeviceMessage();
      return;
    }

    // Remove any leftover no-device message
    const existingMsg = deviceImageContainer.querySelector('.no-device-message');
    if (existingMsg) existingMsg.remove();

    // Show device-specific UI (inside the fieldset — don't unhide fieldset itself)
    const ledLegend = document.getElementById('ledLegend');
    if (ledLegend) ledLegend.style.display = '';
    const ledControls = document.getElementById('ledControls');
    if (ledControls) ledControls.style.display = '';
    const toggleLedList = document.getElementById('toggleLedList');
    if (toggleLedList) toggleLedList.style.display = '';

    // Check if an existing overlay already exists
    let overlay = deviceImageContainer.querySelector('.led-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.classList.add('led-overlay');
      deviceImageContainer.appendChild(overlay);
    } else {
      overlay.innerHTML = ''; // Clear previous LED indicators
    }

    // Check if the swap button already exists
    let swapDeviceButton = document.getElementById('swapDeviceImage');
    if (!swapDeviceButton) {
      swapDeviceButton = document.createElement('button');
      swapDeviceButton.id = 'swapDeviceImage';
      swapDeviceButton.title = 'Swap Device';
      swapDeviceButton.innerHTML = '<i class="fa-solid fa-right-left"></i>';
      deviceImageContainer.appendChild(swapDeviceButton);
    }
    swapDeviceButton.style.display = (this.selectedDevice === 'Spark' || this.selectedDevice === 'Chromadeck') ? 'block' : 'none';
    if (!swapDeviceButton.dataset.handlerBound) {
      swapDeviceButton.addEventListener('click', async () => this.toggleAltImage());
      swapDeviceButton.addEventListener('touchstart', async (e) => {
        e.preventDefault();
        await this.toggleAltImage();
      }, { passive: true });
      swapDeviceButton.dataset.handlerBound = 'true';
    }
    const useChromadeckDuo = this.selectedDevice === 'Chromadeck' && this.isDuoMode;
    const positionsDevice = this.useAltImage() ? this.editor.devices[deviceName].altLabel : (useChromadeckDuo ? 'Duo' : deviceName);
    const deviceData = await this.getLedPositions(positionsDevice);
    const deviceImageSrc = this.useAltImage() ? this.editor.devices[deviceName].altImage : (useChromadeckDuo ? this.editor.devices['Duo'].image : this.editor.devices[deviceName].image);

    // Store for resize repositioning
    this._deviceData = deviceData;

    // Store for resize repositioning
    this._deviceData = deviceData;

    let deviceSvg = deviceImageContainer.querySelector('.device-svg');
    if (!deviceSvg) {
      deviceSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      deviceSvg.setAttribute('viewBox', `0 0 ${deviceData.original_width} ${deviceData.original_height}`);
      deviceSvg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      deviceSvg.classList.add('device-svg');
      deviceSvg.style.display = 'block';
      deviceSvg.style.width = '100%';
      deviceSvg.style.height = '100%';
      deviceImageContainer.insertBefore(deviceSvg, overlay);
    }
    let svgImage = deviceSvg.querySelector('image');
    if (!svgImage) {
      svgImage = document.createElementNS('http://www.w3.org/2000/svg', 'image');
      svgImage.setAttribute('width', deviceData.original_width);
      svgImage.setAttribute('height', deviceData.original_height);
      deviceSvg.appendChild(svgImage);
    }
    svgImage.setAttribute('href', deviceImageSrc + '?v=' + new Date().getTime());

    requestAnimationFrame(() => {
      const containerRect = deviceImageContainer.getBoundingClientRect();
      const scaleX = containerRect.width / deviceData.original_width;
      const scaleY = containerRect.height / deviceData.original_height;
      deviceData.points.forEach((point, index) => {
        const ledIndicator = document.createElement('div');
        ledIndicator.classList.add('led-indicator');
        ledIndicator.style.left = `${point.x * scaleX}px`;
        ledIndicator.style.top = `${point.y * scaleY}px`;
        this._sizeLedIndicator(ledIndicator, point, deviceData, scaleX);
        ledIndicator.dataset.ledIndex = index;
        overlay.appendChild(ledIndicator);
      });
      this.updateLedIndicators();
    });
  }

  // devices with tightly packed leds (the Infinity) give an led size in image
  // units, either for every led or per point, so the indicators shrink with
  // the picture instead of using the fixed size from the css
  _sizeLedIndicator(indicator, point, deviceData, scale) {
    const size = point.size || deviceData.led_size;
    if (!size) {
      return;
    }
    const px = `${Math.max(4, size * scale)}px`;
    indicator.style.width = px;
    indicator.style.height = px;
  }

  refreshLedPositions() {
    const deviceImageContainer = document.getElementById('deviceImageContainer');
    if (!deviceImageContainer || !this._deviceData) return;
    const overlay = deviceImageContainer.querySelector('.led-overlay');
    if (!overlay) return;

    requestAnimationFrame(() => {
      const containerRect = deviceImageContainer.getBoundingClientRect();
      const scaleX = containerRect.width / this._deviceData.original_width;
      const scaleY = containerRect.height / this._deviceData.original_height;
      const indicators = overlay.querySelectorAll('.led-indicator');
      this._deviceData.points.forEach((point, index) => {
        const indicator = indicators[index];
        if (indicator) {
          indicator.style.left = `${point.x * scaleX}px`;
          indicator.style.top = `${point.y * scaleY}px`;
          this._sizeLedIndicator(indicator, point, this._deviceData, scaleX);
        }
      });
    });
  }

  // changs the current selection to be the multi, primarily to be used
  // when the pattern is changing from single to multi
  switchToSelectMulti() {
    const selectedLeds = [ this.editor.vortex.engine().leds().ledMulti() ];
    this.refreshLedList();
    this.applyLedSelections(selectedLeds);
  }

  // changs the current selection to be the singles, primarily to be used
  // when the pattern is changing from multi to singles
  switchToSelectSingles() {
    const ledCount = this.isDuoMode ? 2 : this.editor.vortex.engine().leds().ledCount();
    let selectedLeds = [];
    for (let i = 0; i < ledCount; ++i) {
      selectedLeds.push(`${i}`);
    }
    this.refreshLedList();
    this.setMainSelection("0", false);
    this.applyLedSelections(selectedLeds);
  }

  refreshLedList() {
    const ledList = document.getElementById('ledList');
    const ledControls = document.getElementById('ledControls');
    const deviceImageContainer = document.getElementById('deviceImageContainer');
    if (!ledList || !ledControls || !deviceImageContainer) {
      return;
    }

    let selectedLeds = Array.from(ledList.selectedOptions).map(option => option.value);
    this.clearLedList();
    this.clearLedSelections();

    const cur = this.editor.vortex.engine().modes().curMode();
    const isMultiLed = cur && cur.isMultiLed();
    const multiIndex = this.editor.vortex.engine().leds().ledMulti();

    // Enable/disable buttons instead of hiding them
    Array.from(ledControls.querySelectorAll('button')).forEach(button => {
      button.disabled = isMultiLed;
    });

    if (!isMultiLed) {
      const ledCount = this.isDuoMode ? 2 : this.editor.vortex.engine().leds().ledCount();
      for (let pos = 0; pos < ledCount; ++pos) {
        const ledLabel = this.editor.vortex.ledToString(pos + 1);
        const patternName = this.editor.vortex.getPatternName(pos);
        const option = document.createElement('option');
        option.value = pos;
        option.textContent = `${ledLabel} (${patternName})`;
        option.dataset.label = ledLabel;
        option.dataset.pattern = patternName;
        ledList.appendChild(option);
      }

      deviceImageContainer.querySelectorAll('.led-indicator').forEach(indicator => {
        indicator.style.backgroundColor = '';
      });

      // coming from a multi-led mode: select every led with the first as the
      // source (option values are strings, multiIndex is a number)
      if (selectedLeds.includes(`${multiIndex}`)) {
        this.mainSelectedLed = null;
        this.selectAllLeds();
        selectedLeds = Array.from(ledList.selectedOptions).map(option => option.value);
      }
    } else {
      const patternName = this.editor.vortex.getPatternName(multiIndex);
      const option = document.createElement('option');
      option.value = multiIndex;
      option.textContent = `Multi led (${patternName})`;
      option.dataset.label = 'Multi led';
      option.dataset.pattern = patternName;
      ledList.appendChild(option);

      // **Ensure Multi LED is properly selected**
      selectedLeds = [ `${multiIndex}` ];

      // All LED indicators green
      deviceImageContainer.querySelectorAll('.led-indicator').forEach(indicator => {
        indicator.classList.add('main-selected');
      });
    }

    if (!selectedLeds.length && ledList.options.length > 0) {
      selectedLeds = [ledList.options[0].value]; // Default to first
    }

    this.applyLedSelections(selectedLeds);
    // redraw the indicators, otherwise a multi-led mode's all-green leds stick
    this.updateLedIndicators(null, this.getMainSelectedLed());
  }

  clearLedList() {
    const ledList = document.getElementById('ledList');
    ledList.innerHTML = '';
  }

  clearLedSelections() {
    const ledList = document.getElementById('ledList');
    for (let option of ledList.options) {
      option.selected = false;
    }
  }

  applyLedSelections(selectedLeds) {
    const ledList = document.getElementById('ledList');
    for (let option of ledList.options) {
      option.selected = selectedLeds.includes(option.value) || (selectedLeds === option.value);
    }
  }

  handleLedSelectionChange(propagate = true) {
    const targetLeds = this.getSelectedLeds();
    const mainSelectedLed = this.getMainSelectedLed();
    // Default to first if unset
    this.updateLedIndicators(targetLeds, mainSelectedLed);
    if (propagate) {
      console.log("Dispatching: [ledsChange]");
      document.dispatchEvent(new CustomEvent('ledsChange', { detail: { targetLeds, mainSelectedLed } }));
    }
  }

  getSelectedLeds() {
    const ledList = document.getElementById('ledList');
    // TODO: need to check this instead so that adding a new mode while no leds are selected but it causes other issues
    //if (!ledList || ledList.selectedOptions === null || typeof ledList.seletedOptions === 'undefined')  {
    if (!ledList) {
      return null;
    }
    return Array.from(ledList.selectedOptions).map(option => option.value);
  }

  getMainSelectedLed() {
    const targetLeds = this.getSelectedLeds();
    if (targetLeds === null  || targetLeds.length === 0) {
      return null;
    }
    if (this.mainSelectedLed === null) {
      this.mainSelectedLed = (targetLeds.length > 0) ? targetLeds[0] : null;
    }
    if (!this.mainSelectedLed || !targetLeds.includes(this.mainSelectedLed)) {
      this.mainSelectedLed = (targetLeds.length > 0) ? targetLeds[0] : null;
    }
    return this.mainSelectedLed;
  }

  handlePatternChange() {
    this.refreshLedList();
  }

  updateLedIndicators(selectedLeds = null, mainSelectedLed = null) {
    if (!selectedLeds) {
      selectedLeds = this.getSelectedLeds();
    }
    if (!selectedLeds) {
      return;
    }
    if (mainSelectedLed === null) {
      mainSelectedLed = selectedLeds.length > 0 ? selectedLeds[0] : null;
    }

    const isMulti = this.isCurModeMultiLed();
    const ledIndicators = document.querySelectorAll('.led-indicator');
    if (!ledIndicators) return;

    ledIndicators.forEach(indicator => {
      const index = Number(indicator.dataset.ledIndex);
      indicator.classList.remove('main-selected'); // Reset styles first

      if (isMulti) {
        indicator.classList.add('main-selected');
      } else {
        if (selectedLeds.includes(index.toString())) {
          indicator.classList.add('selected');
          if (index == mainSelectedLed) {
            indicator.classList.add('main-selected');
          }
        } else {
          indicator.classList.remove('selected');
        }
      }
      indicator.style.backgroundColor = '';
    });
    this.renderLedListView(mainSelectedLed);
  }

  // draw the custom led list: one thin row per option of the hidden select,
  // with the led's pattern and a preview of its colorset
  renderLedListView(mainLed = null) {
    const view = document.getElementById('ledListView');
    const ledList = document.getElementById('ledList');
    if (!view || !ledList || view.classList.contains('hidden')) {
      return;
    }
    const cur = this.editor.vortex.engine().modes().curMode();
    if (mainLed === null) {
      mainLed = this.getMainSelectedLed();
    }
    const scrollTop = view.scrollTop;
    view.innerHTML = '';
    Array.from(ledList.options).forEach((option, index) => {
      const row = document.createElement('div');
      row.className = 'led-list-row';
      row.dataset.index = index;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', option.selected ? 'true' : 'false');
      if (option.selected) {
        row.classList.add(option.value === String(mainLed) ? 'main-selected' : 'selected');
      }

      const name = document.createElement('span');
      name.className = 'led-list-name';
      name.textContent = option.dataset.label || option.textContent;
      const pattern = document.createElement('span');
      pattern.className = 'led-list-pattern';
      pattern.textContent = option.dataset.pattern || '';
      const swatches = document.createElement('span');
      swatches.className = 'led-list-swatches';
      const set = cur ? cur.getColorset(Number(option.value)) : null;
      const numColors = set ? set.numColors() : 0;
      for (let i = 0; i < numColors; ++i) {
        const col = set.get(i);
        const swatch = document.createElement('span');
        swatch.className = 'led-list-swatch';
        swatch.style.background = `rgb(${col.red}, ${col.green}, ${col.blue})`;
        swatches.appendChild(swatch);
      }

      row.append(name, pattern, swatches);
      row.title = option.textContent;
      view.appendChild(row);
    });
    view.scrollTop = scrollTop;
  }

  selectAllLeds(propagate = true) {
    const ledList = document.getElementById('ledList');
    if (!ledList) {
      return;
    }
    for (let option of ledList.options) {
      option.selected = true;
    }
    this.handleLedSelectionChange(propagate);
  }

  selectNoneLeds(propagate = true) {
    const ledList = document.getElementById('ledList');
    if (!ledList) {
      return;
    }
    for (let option of ledList.options) {
      option.selected = false;
    }
    this.handleLedSelectionChange(propagate);
  }

  invertLeds() {
    const ledList = document.getElementById('ledList');
    if (!ledList) {
      return;
    }
    for (let option of ledList.options) {
      option.selected = !option.selected;
    }
    this.handleLedSelectionChange();
  }

  evenLeds() {
    const ledList = document.getElementById('ledList');
    if (!ledList) {
      return;
    }
    for (let i = 0; i < ledList.options.length; i++) {
      ledList.options[i].selected = (i % 2 === 0);
    }
    this.handleLedSelectionChange();
  }

  oddLeds() {
    const ledList = document.getElementById('ledList');
    if (!ledList) {
      return;
    }
    for (let i = 0; i < ledList.options.length; i++) {
      ledList.options[i].selected = (i % 2 !== 0);
    }
    this.handleLedSelectionChange();
  }

  randomLeds(probability = 0.5) {
    const ledList = document.getElementById('ledList');
    if (!ledList) {
      return;
    }
    for (let option of ledList.options) {
      option.selected = Math.random() < probability;
    }
    this.handleLedSelectionChange();
  }

  _cancelDrag() {
    if (this.selectionBox) {
      document.body.removeChild(this.selectionBox);
      this.selectionBox = null;
    }
    this.isDragging = false;
  }

  // Mouse handling for LED selection box
  onMouseDown(event) {
    if (event.button !== 0) return; // left mouse
    event.preventDefault();

    this._cancelDrag();

    // ignore clicks on the swap device image button which is in the led select
    // area when the spark is the selected device
    const target = event.target;
    if (target.closest('#swapDeviceImage')) {
      return;
    }

    this.isDragging = true;
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.currentX = event.clientX;
    this.currentY = event.clientY;
    this.dragStartTime = Date.now();

    this.selectionBox = document.createElement('div');
    this.selectionBox.classList.add('selection-box');
    document.body.appendChild(this.selectionBox);

    this.selectionBox.style.left = `${this.startX + window.scrollX}px`;
    this.selectionBox.style.top = `${this.startY + window.scrollY}px`;
  }

  onMouseMove(event) {
    if (!this.isDragging) return;
    event.preventDefault();

    this.currentX = event.clientX;
    this.currentY = event.clientY;

    this.selectionBox.style.width = `${Math.abs(this.currentX - this.startX)}px`;
    this.selectionBox.style.height = `${Math.abs(this.currentY - this.startY)}px`;
    this.selectionBox.style.left = `${Math.min(this.currentX, this.startX) + window.scrollX}px`;
    this.selectionBox.style.top = `${Math.min(this.currentY, this.startY) + window.scrollY}px`;
  }

  handleClickOnLed(indicator, event) {
    const clickedLedIndex = indicator.dataset.ledIndex;
    const isSelected = indicator.classList.contains('selected');
    const isCtrl = event.ctrlKey;
    const isShift = event.shiftKey;

    if (!isSelected) {
      if (isCtrl) {
        return; // Do nothing when clicking a red LED while holding CTRL
      } else if (isShift) {
        this.selectLed(clickedLedIndex, true, false);
        if (!this.mainSelectedLed) {
          this.setMainSelection(clickedLedIndex, false);
        }
      } else {
        this.unselectAllLeds();
        this.selectLed(clickedLedIndex, true, false);
        this.setMainSelection(clickedLedIndex, false);
      }
    } else {
      if (isCtrl) {
        this.deselectLed(clickedLedIndex);
      } else if (isShift) {
        return; // Do nothing when clicking a green LED while holding SHIFT
      } else {
        this.setMainSelection(clickedLedIndex, false);
      }
    }
  }

  handleBoxSelection(startX, startY, endX, endY, event) {
    const isCtrl = event.ctrlKey;
    const isShift = event.shiftKey;
    const deviceImageContainer = document.getElementById('deviceImageContainer');
    const rect = deviceImageContainer.getBoundingClientRect();

    let selectedIndices = [];
    let deselectedIndices = [];
    let allIndices = [];

    document.querySelectorAll('.led-indicator').forEach(indicator => {
      const ledRect = indicator.getBoundingClientRect();
      const ledX = ledRect.left - rect.left + ledRect.width / 2;
      const ledY = ledRect.top - rect.top + ledRect.height / 2;
      const ledIndex = indicator.dataset.ledIndex;

      if (ledX >= startX && ledX <= endX && ledY >= startY && ledY <= endY) {
        allIndices.push(ledIndex);
        if (indicator.classList.contains('selected')) {
          deselectedIndices.push(ledIndex);
        } else {
          selectedIndices.push(ledIndex);
        }
      }
    });

    if (isShift) {
      // Shift → Add all red indicators in the box without changing other selections
      selectedIndices.forEach(index => this.selectLed(index, true, false));
      if (!this.mainSelectedLed && selectedIndices.length > 0) {
        this.setMainSelection(Math.min(...selectedIndices), false);
      }
    } else if (isCtrl) {
      // Ctrl → Remove all green indicators from the selection
      allIndices.forEach(index => this.deselectLed(index));
    } else {
      // Default → Select all in the box (don't toggle)
      this.unselectAllLeds();
      allIndices.forEach(index => this.selectLed(index, true, false));
      if (allIndices.length > 0) {
        this.setMainSelection(Math.min(...allIndices), false);
      }
    }
  }

  unselectAllLeds() {
    document.querySelectorAll('.led-indicator.selected').forEach(indicator => {
      indicator.classList.remove('selected');
    });

    document.querySelectorAll('#ledList option').forEach(option => {
      option.selected = false;
    });

    this.mainSelectedLed = null;
  }

  deselectLed(index) {
    const indicator = document.querySelector(`.led-indicator[data-led-index='${index}']`);
    if (indicator) {
      indicator.classList.remove('selected');
    }

    const option = document.querySelector(`#ledList option[value='${index}']`);
    if (option) {
      option.selected = false;
    }

    const selectedLeds = this.getSelectedLeds();
    if (this.mainSelectedLed === index) {
      this.setMainSelection(selectedLeds.length ? selectedLeds[0] : null, false);
    }
  }

  isCurModeMultiLed() {
    const cur = this.editor.vortex.engine().modes().curMode();
    return (cur && cur.isMultiLed());
  }

  onMouseUp(event) {
    if (event.button !== 0) return;
    event.preventDefault();

    // ignore clicks on the swap device image button which is in the led select
    // area when the spark is the selected device
    const target = event.target;
    if (target && typeof target.closest === 'function' && target.closest('#swapDeviceImage')) {
      return;
    }

    if (!this.selectionBox) {
      this.isDragging = false;
      return;
    }

    if (this.selectionBox) {
      document.body.removeChild(this.selectionBox);
      this.selectionBox = null;
    }

    if (!this.isDragging) {
      return;
    }

    this.isDragging = false;
    if (this.isCurModeMultiLed()) {
      Notification.failure("Switch to a single-led pattern to make individual led selections", 4000);
      return;
    }

    const deviceImageContainer = document.getElementById('deviceImageContainer');
    const rect = deviceImageContainer.getBoundingClientRect();

    let startX = Math.min(this.startX, this.currentX) - rect.left;
    let startY = Math.min(this.startY, this.currentY) - rect.top;
    let endX = Math.max(this.startX, this.currentX) - rect.left;
    let endY = Math.max(this.startY, this.currentY) - rect.top;

    // Ensure within container
    startX = Math.max(startX, 0);
    startY = Math.max(startY, 0);
    endX = Math.min(endX, rect.width);
    endY = Math.min(endY, rect.height);

    const isClick = Math.abs(startX - endX) <= 3 && Math.abs(startY - endY) <= 3;
    const clickX = (startX + endX) / 2;
    const clickY = (startY + endY) / 2;

    let clickedLed = null;
    let ledIndicators = Array.from(document.querySelectorAll('.led-indicator'));

    // Determine which LED (if any) was clicked
    for (let indicator of ledIndicators) {
      const ledRect = indicator.getBoundingClientRect();
      const ledX1 = ledRect.left - rect.left;
      const ledY1 = ledRect.top - rect.top;
      const ledX2 = ledRect.right - rect.left;
      const ledY2 = ledRect.bottom - rect.top;

      if (clickX >= ledX1 && clickX <= ledX2 && clickY >= ledY1 && clickY <= ledY2) {
        clickedLed = indicator;
        break;
      }
    }

    if (isClick) {
      if (!clickedLed) {
        this.unselectAllLeds();
      } else {
        this.handleClickOnLed(clickedLed, event);
      }
    } else {
      this.handleBoxSelection(startX, startY, endX, endY, event);
    }

    this.handleLedSelectionChange();
  }

  // Add these methods to your LedSelectPanel class

  onTouchStart(event) {
    event.preventDefault();
    this._cancelDrag();
    const touch = event.touches[0];
    this.isDragging = true;
    this.startX = touch.clientX;
    this.startY = touch.clientY;
    this.currentX = touch.clientX;
    this.currentY = touch.clientY;
    this.dragStartTime = Date.now();

    this.selectionBox = document.createElement('div');
    this.selectionBox.classList.add('selection-box');
    document.body.appendChild(this.selectionBox);

    this.selectionBox.style.left = `${this.startX + window.scrollX}px`;
    this.selectionBox.style.top = `${this.startY + window.scrollY}px`;
  }

  onTouchMove(event) {
    if (!this.isDragging) return;
    event.preventDefault();
    const touch = event.touches[0];
    this.currentX = touch.clientX;
    this.currentY = touch.clientY;

    this.selectionBox.style.width = `${Math.abs(this.currentX - this.startX)}px`;
    this.selectionBox.style.height = `${Math.abs(this.currentY - this.startY)}px`;
    this.selectionBox.style.left = `${Math.min(this.currentX, this.startX) + window.scrollX}px`;
    this.selectionBox.style.top = `${Math.min(this.currentY, this.startY) + window.scrollY}px`;
  }

  onTouchEnd(event) {
    event.preventDefault();
    if (!this.isDragging) return;

    if (this.selectionBox) {
      document.body.removeChild(this.selectionBox);
      this.selectionBox = null;
    }

    this.isDragging = false;
    const deviceImageContainer = document.getElementById('deviceImageContainer');
    const rect = deviceImageContainer.getBoundingClientRect();
    let startX = Math.min(this.startX, this.currentX) - rect.left;
    let startY = Math.min(this.startY, this.currentY) - rect.top;
    let endX = Math.max(this.startX, this.currentX) - rect.left;
    let endY = Math.max(this.startY, this.currentY) - rect.top;

    // Ensure within container
    startX = Math.max(startX, 0);
    startY = Math.max(startY, 0);
    endX = Math.min(endX, rect.width);
    endY = Math.min(endY, rect.height);

    const isClick = Math.abs(startX - endX) <= 3 && Math.abs(startY - endY) <= 3;
    const clickX = (startX + endX) / 2;
    const clickY = (startY + endY) / 2;

    let clickedLed = null;
    const ledIndicators = Array.from(document.querySelectorAll('.led-indicator'));
    for (let indicator of ledIndicators) {
      const ledRect = indicator.getBoundingClientRect();
      const ledX1 = ledRect.left - rect.left;
      const ledY1 = ledRect.top - rect.top;
      const ledX2 = ledRect.right - rect.left;
      const ledY2 = ledRect.bottom - rect.top;
      if (clickX >= ledX1 && clickX <= ledX2 && clickY >= ledY1 && clickY <= ledY2) {
        clickedLed = indicator;
        break;
      }
    }

    if (isClick) {
      if (!clickedLed) {
        this.unselectAllLeds();
      } else {
        this.handleClickOnLed(clickedLed, event);
      }
    } else {
      this.handleBoxSelection(startX, startY, endX, endY, event);
    }

    this.handleLedSelectionChange();
  }


  selectLed(index, selected = true, update = true) {
    const ledList = document.getElementById('ledList');
    let option = ledList.querySelector(`option[value='${index}']`);
    if (!option) {
      return; // no adding new options
    }
    option.selected = selected;
    if (update) {
      this.handleLedSelectionChange();
    }
  }

  setMainSelection(ledIndex, update = true) {
    this.mainSelectedLed = ledIndex;
    document.querySelectorAll('.led-indicator').forEach(indicator => {
      indicator.classList.toggle('main-selected', indicator.dataset.ledIndex === ledIndex);
    });

    if (update) {
      this.handleLedSelectionChange(); // Trigger panel updates
    }
  }

  onActive() {
    if (this.selectedDevice) {
      this.renderLedIndicators(this.selectedDevice);
    }
  }
}

