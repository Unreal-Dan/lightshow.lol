/* VortexEditor.js */
import Lightshow from './Lightshow.js';
import AboutPanel from './AboutPanel.js';
import AnimationPanel from './AnimationPanel.js';
import PatternPanel from './PatternPanel.js';
import ColorsetPanel from './ColorsetPanel.js';
import ColorPickerPanel from './ColorPickerPanel.js';
import DevicePanel from './DevicePanel.js';
import ModesPanel from './ModesPanel.js';
import LedSelectPanel from './LedSelectPanel.js';
import Modal from './Modal.js';
import VortexPort from './VortexPort.js';
import WelcomePanel from './WelcomePanel.js';
import ChromalinkPanel from './ChromalinkPanel.js';
import CommunityBrowserPanel from './CommunityBrowserPanel.js';
import DuoEditorPanel from './DuoEditorPanel.js';
import UpdatePanel from './UpdatePanel.js';
import LayoutPanel from './LayoutPanel.js';
import AxonPanel from './AxonPanel.js';
import DockManager from './DockManager.js';
import Notification from './Notification.js';
import VortexLib from './VortexLib.js';
import ContextMenu from './ContextMenu.js';
import { VERSION } from './version.js';  // Adjust path if needed
import { wikiUrl } from './wiki-url.js';
import { communityUrl } from './community-url.js';

import * as BLE from './ble.js'; // Import BLE module

export default class VortexEditor {
  constructor(vortexLib) {
    // store the vortexlib reference
    this.vortexLib = vortexLib;
    this.devices = null;

    // initialize the vortex container inside vortexlib
    this.vortex = new vortexLib.Vortex();
    this.vortex.init();
    this.vortex.setLedCount(1);

    // run a tick with the vortex container
    this.vortexLib.RunTick(this.vortex);

    // local server if the hostname is not lightshow.lol
    this.isLocalServer = !window.location.hostname.startsWith('lightshow.lol');

    // create a version overlay text in the bottom left
    const vlibVersion = this.vortex.getVersion();
    this.createVersionOverlay(`v${VERSION} (VortexLib v${vlibVersion})`);

    // Undo/redo tracking
    this._undoDescriptions = [];
    this._undoIndex = 0;

    // Create and append canvas dynamically
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'lightshowCanvas';
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    document.body.appendChild(this.canvas);

    // Initialize VortexPort
    this.vortexPort = new VortexPort(this, this.useBLE);

    // Instantiate Lightshow
    this.lightshow = new Lightshow(vortexLib, this.vortex, this.canvas);
    this.lightshow.editor = this;

    // for tracking mobile panel switches
    this.activePanelId = null;

    // Instantiate Panels
    this.welcomePanel = new WelcomePanel(this);
    this.aboutPanel = new AboutPanel(this);
    this.animationPanel = new AnimationPanel(this);
    this.ledSelectPanel = new LedSelectPanel(this);
    this.patternPanel = new PatternPanel(this);
    this.colorsetPanel = new ColorsetPanel(this);
    this.devicePanel = new DevicePanel(this);
    this.modesPanel = new ModesPanel(this);
    this.colorPickerPanel = new ColorPickerPanel(this);
    this.updatePanel = new UpdatePanel(this);
    this.chromalinkPanel = new ChromalinkPanel(this);
    this.communityBrowserPanel = new CommunityBrowserPanel(this);
    this.duoEditorPanel = new DuoEditorPanel(this);
    this.duoCommunityPanel = new CommunityBrowserPanel(this);
    this.layoutPanel = new LayoutPanel(this);
    this.axonPanel = new AxonPanel(this);
    this.panels = [
      this.welcomePanel,
      this.aboutPanel,
      this.animationPanel,
      // led select must be before pattern and colorset
      this.ledSelectPanel,
      this.patternPanel,
      this.colorsetPanel,
      this.devicePanel,
      this.modesPanel,
      this.colorPickerPanel,
      this.updatePanel,
      this.chromalinkPanel,
      this.communityBrowserPanel,
      this.layoutPanel,
      this.axonPanel,
    ];
    if (this.detectMobile()) {
      this.panels.push(this.duoEditorPanel);
    }
    let allGood = true;
    this.panels.forEach((panel, index) => {
      if (!panel) {
        console.log("Failed to instantiated #" + index);
        allGood = false;
      }
    });
    if (allGood) {
      console.log("All panels instantiated successfully.");
    }
    // Initialize Dock Manager (desktop only)
    this.dockManager = new DockManager(this);

    this.mobileTabs = [
      // IDs of panels to include as tabs on mobile
      'welcomePanel',
      'animationPanel',
      'patternPanel',
      'colorsetPanel',
      'devicePanel',
      'modesPanel',
      'ledSelectPanel',
      'communityBrowserPanel',
      'layoutPanel',
      'duoEditorPanel'
    ];
  }

  pushUndoState(description) {
    this.vortex.addUndoBuffer();
    while (this._undoIndex > 0) {
      this._undoDescriptions.pop();
      this._undoIndex--;
    }
    this._undoDescriptions.push(description);
  }

  async initialize() {
    // Load dependencies
    await this.loadAssets();

    // Start the lightshow
    this.lightshow.start();

    // I think the 3rd party dependencies are triggering some kind of async
    // loading of their own and we need to let it finish before appending the
    // panels to the page, otherwise the panels end up down below
    await this.sleep(300);

    // In `VortexEditor.js` inside the `initialize` method:
    if (this.detectMobile()) {
      const panelContainer = document.createElement('div');
      panelContainer.className = 'mobile-panel-container';

      // Create a container for the hamburger button and its dropdown menu
      const tabButtonsContainer = document.createElement('div');
      tabButtonsContainer.className = 'mobile-tab-buttons';

      // Create panel content container
      const panelContentContainer = document.createElement('div');
      panelContentContainer.className = 'mobile-panel-content';

      // Append the containers
      panelContainer.appendChild(tabButtonsContainer);
      panelContainer.appendChild(panelContentContainer);
      document.body.appendChild(panelContainer);
    }

    // Desktop: initialize dock manager, register panels, attach overlays to body
    if (!this.detectMobile()) {
      await this.setupDesktopDock();
    } else {
      // Mobile: append all panels to the mobile panel container
      const panelContainer = document.querySelector('.mobile-panel-content');
      if (panelContainer) {
        this.panels.forEach((panel) => panel.appendTo(panelContainer));
      }
    }

    // Initialize Panels
    this.panels.forEach((panel) => panel.initialize());

    // Handle URL-imported mode data
    this.importModeDataFromUrl();

    // Right-click context menu on canvas
    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const menu = ContextMenu.getInstance();
      const items = [];
      const curMode = this.vortex.engine().modes().curMode();

      if (curMode) {
        const mainLed = this.ledSelectPanel.getMainSelectedLed();
        items.push({
          label: 'Copy Mode',
          action: () => this.modesPanel.copyMode()
        });
        if (mainLed !== null) {
          items.push({
            label: 'Copy Colorset',
            action: () => this.modesPanel.copyColorset()
          });
          items.push({
            label: 'Copy Pattern',
            action: () => this.modesPanel.copyPattern()
          });
        }
        items.push({ separator: true });
        items.push({
          label: 'Get Link',
          action: () => this.modesPanel.showLinkModeModal()
        });
        items.push({
          label: 'Share Mode',
          action: () => this.modesPanel.shareModeToCommunity()
        });
        items.push({ separator: true });
      }
      items.push({
        label: 'Paste',
        action: () => this.modesPanel.paste()
      });
      items.push({ separator: true });
      items.push({
        label: 'Undo',
        action: () => this.vortex.undo()
      });
      items.push({
        label: 'Redo',
        action: () => this.vortex.redo()
      });

      items.push({ separator: true });
      items.push({
        label: 'Help',
        action: () => this.showHelpPopup()
      });

      if (items.length > 0) {
        menu.show(e.clientX, e.clientY, items);
      }
    });

    // Keydown event to show updatePanel
    document.addEventListener('keydown', async (event) => {
      if (event.key === 'Insert') {
        const device = this.devicePanel.selectedDevice;
        if (!device || device === 'None') {
          Notification.failure("Select a device first");
          return;
        }
        const deviceVersions = await this.getLatestFirmwareVersions(device);
        const latestVersion = deviceVersions.firmware.version;
        this.updatePanel.displayFirmwareUpdateInfo(device, 'N/A',
          latestVersion, communityUrl('/community/downloads'));
        this.updatePanel.show();
      }
    });

    // Undo/Redo via Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z
    document.addEventListener('keydown', (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      const isUndo = event.key === 'z' && !event.shiftKey;
      const isRedo = event.key === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey);
      if (!isUndo && !isRedo) return;
      event.preventDefault();
      if (isUndo) {
        if (!this.vortex.undo()) return;
        if (this._undoIndex < this._undoDescriptions.length) {
          const desc = this._undoDescriptions[this._undoDescriptions.length - ++this._undoIndex];
          this._showUndoLog(desc, 'undo');
        }
      } else {
        if (!this.vortex.redo()) return;
        if (this._undoIndex > 0) {
          const desc = this._undoDescriptions[this._undoDescriptions.length - this._undoIndex--];
          this._showUndoLog(desc, 'redo');
        }
      }
      this.modesPanel.refreshModeList();
      this.modesPanel.refreshOtherPanels();
      this.demoModeOnDevice();
    });

    // detect the postmessage from vortex community to send over a mode
    window.addEventListener('message', (event) => {
      // this handler only decodes mode/pattern imports. other scripts and
      // extensions post all kinds of unrelated payloads to the window (eg. the
      // setImmediate helpers post raw strings), so ignore anything that is not
      // an object carrying a mode/pattern type and a string `data` — silently,
      // without logging, since it is not an import attempt.
      if (typeof event.data !== 'object' || event.data === null ||
          (event.data.type !== 'mode' && event.data.type !== 'pattern') ||
          typeof event.data.data !== 'string') {
        return;
      }
      let { type, data } = event.data;

      const allowed = ['https://vortex.community', 'https://lightshow.lol'];
      if (this.isLocalServer) allowed.push('http://localhost:3000');
      if (!allowed.includes(event.origin)) {
        console.warn('Rejected import from unauthorized origin:', event.origin);
        return;
      }

      console.log('Received mode/pattern import from', event.origin);

      if (this._importingFromUrl && type === 'mode') {
        console.log('Skipping postMessage — mode already imported from URL');
        this._importingFromUrl = false;
        return;
      }

      try {
        // Decode Base64 URL-safe format
        data = data.replace(/-/g, '+').replace(/_/g, '/');
        while (data.length % 4 !== 0) {
          data += '=';
        }

        // Decode Base64
        const binaryString = atob(data);
        const byteArray = new Uint8Array(binaryString.length);

        for (let i = 0; i < binaryString.length; i++) {
          byteArray[i] = binaryString.charCodeAt(i);
        }

        let modeJson;

        // Attempt direct JSON parsing first
        try {
          modeJson = JSON.parse(new TextDecoder().decode(byteArray));
        } catch {
          // If direct parsing fails, assume it's compressed and try decompressing
          try {
            const decompressedJson = pako.inflate(byteArray, { to: 'string' });
            modeJson = JSON.parse(decompressedJson);
          } catch (error) {
            throw new Error("Invalid mode data: unable to parse or decompress.");
          }
        }

        if (type === 'mode') {
          try {
            this.modesPanel.importModeFromData(modeJson, true);
            console.log('Mode loaded successfully via postMessage');
          } catch (error) {
            console.error('Error loading mode via postMessage:', error);
          }
        }
        if (type === 'pattern') {
          try {
            this.modesPanel.importPatternFromData(modeJson, true);
            console.log('Pattern loaded successfully via postMessage');
          } catch (error) {
            console.error('Error loading pattern via postMessage:', error);
          }
        }

      } catch (error) {
        console.error('Error decoding or decompressing mode data:', error);
      }
    });

    // Set window name so VortexCommunity can focus this tab
    window.name = 'lightshowTab';

    // BroadcastChannel for same-origin cross-tab communication with VortexCommunity
    try {
      const bridge = new BroadcastChannel('vortex-bridge');
      bridge.addEventListener('message', (e) => {
        const { type, data } = e.data;
        switch (type) {
          case 'ping':
            bridge.postMessage({ type: 'pong' });
            break;
          case 'importMode':
            if (data) {
              this.modesPanel.importModeFromData(data, true);
              Notification.success('Mode imported from Community');
            }
            break;
          case 'importPattern':
            if (data) {
              this.modesPanel.importPatternFromData(data, true);
              Notification.success('Pattern imported from Community');
            }
            break;
        }
      });
      bridge.postMessage({ type: 'ready' });
      this._bridge = bridge;
    } catch (e) {
      console.log('BroadcastChannel not supported, cross-tab bridge unavailable');
    }

    window.addEventListener('resize', () => {
      if (!this.detectMobile()) {
        this.dockManager.updateCanvasLayout();
      } else {
        this.lightshow.updateLayout(true);
      }
    });

    // In `VortexEditor.js` inside the `initialize` method:
    if (this.detectMobile()) {
      // Create the context menu container for panel options
      const hamburgerMenu = document.createElement('div');
      hamburgerMenu.className = 'mobile-hamburger-menu';
      hamburgerMenu.style.display = 'none';

      // Populate the menu with panel items
      this.panels.forEach((panel) => {
        if (this.mobileTabs.includes(panel.panel.id) && panel.canOpen()) {
          const menuItem = document.createElement('div');
          menuItem.className = 'mobile-hamburger-menu-item';
          menuItem.innerText = panel.panel.title;
          menuItem.addEventListener('click', () => {
            this.setActiveTab(panel.panel.id);
            hamburgerMenu.style.display = 'none'; // close menu after selection
          });
          hamburgerMenu.appendChild(menuItem);
        }
      });

      // Create the hamburger button
      const hamburgerButton = document.createElement('button');
      hamburgerButton.className = 'mobile-hamburger-button';
      hamburgerButton.innerHTML = '&#9776;'; // hamburger icon

      // Toggle the hamburger menu on click and touch events
      hamburgerButton.addEventListener('touchstart', (e) => {
        e.stopPropagation();
        hamburgerMenu.style.display = hamburgerMenu.style.display === 'none' ? 'block' : 'none';
      });

      const tabButtonsContainer = document.querySelector('.mobile-tab-buttons');
      tabButtonsContainer.appendChild(hamburgerButton);
      tabButtonsContainer.appendChild(hamburgerMenu);

      // Apply the mobile layout adjustments
      this.applyLayout();
    }
  }

  // for when the duo-editor option becomes available
  rebuildHamburgerMenu() {
    const hamburgerMenu = document.querySelector('.mobile-hamburger-menu');
    if (!hamburgerMenu) return;

    // Clear old items
    hamburgerMenu.innerHTML = '';

    this.panels.forEach((panel) => {
      if (this.mobileTabs.includes(panel.panel.id) && (!panel.canOpen || panel.canOpen())) {
        const menuItem = document.createElement('div');
        menuItem.className = 'mobile-hamburger-menu-item';
        menuItem.innerText = panel.panel.title;
        menuItem.addEventListener('click', () => {
          this.setActiveTab(panel.panel.id);
          hamburgerMenu.style.display = 'none'; // close menu after selection
        });
        hamburgerMenu.appendChild(menuItem);
      }
    });
  }

  // Function to create the version overlay
  createVersionOverlay(versionText = "v1.0.0") {
    // Check if overlay already exists
    let overlay = document.getElementById('versionOverlay');
    if (!overlay) {
      // Create overlay element
      overlay = document.createElement('div');
      overlay.id = 'versionOverlay';
      document.body.appendChild(overlay);
    }

    // Style the overlay
    Object.assign(overlay.style, {
      position: 'fixed',
      background: 'rgba(0, 0, 0, 0.1)', // Semi-transparent background
      color: 'rgba(255, 255, 255, 0.2)', // semi transparent text
      padding: '5px 10px',
      borderRadius: '5px',
      fontSize: '14px',
      fontFamily: 'Arial, sans-serif',
      pointerEvents: 'none', // Prevent interactions
      zIndex: '9999',
    });

    if (this.detectMobile()) {
      overlay.style.top = '10px';
      overlay.style.left = '10px';
    } else {
      overlay.style.bottom = '10px';
      overlay.style.left = '10px';
      // Will be repositioned to canvas left when updateCanvasLayout runs
    }

    // Set version text
    overlay.innerText = `${versionText}`;
  }

  // sleep function
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  // helper for 1.3.0 compatibility version check
  isVersionGreaterOrEqual(currentVersion, targetVersion = '1.3.0') {
    const currentParts = currentVersion.split('.').map(Number);
    const targetParts = targetVersion.split('.').map(Number);

    for (let i = 0; i < targetParts.length; i++) {
      if (currentParts[i] > targetParts[i]) return true;
      if (currentParts[i] < targetParts[i]) return false;
    }
    return true;
  }

  async loadAssets() {
    this.loadStylesheet("mainStyles", "css/styles.css");
    this.loadStylesheet("fontsAwesomeStyles", "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.6.0/css/all.min.css");
    await this.loadScript("pako", "https://cdn.jsdelivr.net/npm/pako@2.1.0/dist/pako.min.js");
    await this.loadScript("jszip", "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js");
    await this.loadScript("lzstring", "https://cdnjs.cloudflare.com/ajax/libs/lz-string/1.4.4/lz-string.min.js");

    // fetch devices json
    const res = await fetch('js/devices.json', { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Failed to load devices JSON (${res.status} ${res.statusText}): ${url}`);
    }
    this.devices = await res.json();
    // the Axon needs a VortexLib built with its motion and behaviour support,
    // hide it until the deployed library has it
    if (this.devices.Axon && (typeof this.vortex.behaviours !== 'function' ||
        typeof this.vortexLib.BehaviourNodeInfo !== 'function')) {
      delete this.devices.Axon;
    }

    // Dynamically load ESPTool
    window.esptoolPackage = await import("https://cdn.jsdelivr.net/gh/adafruit/Adafruit_WebSerial_ESPTool@latest/dist/web/index.js");
  }

  // Utility to dynamically load a script with cache buster
  loadScript(name, src, isModule = false) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const cacheBuster = `?v=${new Date().getTime()}`;
      script.src = `${src}${cacheBuster}`;
      script.id = name;
      if (isModule) script.type = 'module';
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  // Utility to dynamically load a stylesheet with cache buster
  loadStylesheet(name, href) {
    const link = document.createElement('link');
    const cacheBuster = `?v=${new Date().getTime()}`;
    link.rel = 'stylesheet';
    link.id = name;
    link.href = `${href}${cacheBuster}`;
    document.head.appendChild(link);
  }

  /**
   * Desktop only: warn when the browser gives the editor too little room.
   * Browsers don't expose the page zoom level (devicePixelRatio mixes zoom
   * with OS display scaling, so it false-alarms on Retina / scaled screens),
   * but the CSS-pixel viewport is what actually matters: zooming in, a small
   * window and heavy OS scaling all shrink it the same way. Checks on load,
   * then again whenever a resize settles into "too small" from "fine".
   */
  watchViewportSize() {
    if (this.detectMobile()) return;
    const MIN_W = 1200;
    const MIN_H = 600;
    const tooSmall = () => window.innerWidth < MIN_W || window.innerHeight < MIN_H;
    const warn = () => Notification.warning(
      'Your browser window is small for the editor, so panels may overlap. '
      + 'If the page is zoomed in, press Ctrl/Cmd + 0 to reset the zoom, or make the window bigger.',
      10000);

    let wasSmall = tooSmall();
    if (wasSmall) warn();

    let timer = null;
    window.addEventListener('resize', () => {
      clearTimeout(timer);
      // wait for the resize / zoom to settle so dragging a window edge
      // doesn't spam notifications
      timer = setTimeout(() => {
        const small = tooSmall();
        if (small && !wasSmall) warn();
        wasSmall = small;
      }, 1000);
    });
  }

  detectMobile() {
    // isMobile is used to manage layout so we use seperate var here to
    // prevent regex'ing the userAgent over and over
    if (this.detectedMobile) {
      return true
    }
    const userAgent = navigator.userAgent || navigator.vendor || window.opera;
    if (/android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(userAgent)) {
      this.detectedMobile = true;
    }
    return this.detectedMobile;
  }

  isBLESupported() {
    return navigator.bluetooth !== undefined;
  }

  /**
   * Desktop only: create the dock areas, register every panel with the
   * DockManager, then restore the saved layout (or apply the default preset).
   */
  async setupDesktopDock() {
    const dm = this.dockManager;
    await dm.initialize();

    // Suppress auto-save during setup — we'll save once at the end
    dm._suppressSave = true;

    // Dockable panels register on the left; the layout restore below moves
    // them to their real positions
    const dockPanels = [
      this.aboutPanel,
      this.animationPanel,
      this.patternPanel,
      this.colorsetPanel,
      this.devicePanel,
      this.modesPanel,
      this.ledSelectPanel,
      this.communityBrowserPanel,
      this.layoutPanel,
      this.updatePanel,
      this.chromalinkPanel,
      this.axonPanel,
    ];
    dockPanels.forEach(panel => {
      if (panel) dm.register(panel, 'left');
    });

    // Floating-only panels (never docked)
    const floatingOnly = [this.welcomePanel, this.colorPickerPanel];
    floatingOnly.forEach(panel => {
      if (panel) dm.register(panel, null);
    });

    // Restore saved layout; fresh load defaults to the Classic Floating preset
    const restored = dm.restoreLayout();
    if (!restored && this.layoutPanel) {
      this.layoutPanel.applyPreset('classicFloating');
    }

    // Floating-only panels live on body (shown/floated on demand)
    floatingOnly.forEach(panel => {
      if (panel && panel.panel && !document.body.contains(panel.panel)) {
        document.body.appendChild(panel.panel);
      }
    });

    // Re-enable saves and persist final state
    dm._suppressSave = false;
    dm.saveLayout();
    dm.updateCanvasLayout();
  }

  async applyLayout() {
    const isNowMobile = this.detectMobile();
    if (isNowMobile === this.isMobile) {
      return;
    }
    this.isMobile = isNowMobile;

    const currentStylesheet = document.getElementById('mainStyles');
    if (this.isMobile && currentStylesheet) {
      currentStylesheet.href = "css/mobile-styles.css?v=__CACHE_BUSTER__";
    }

    if (isNowMobile) {
      // Switching to mobile: destroy dock areas, reset canvas
      this.dockManager.destroy();
      this.canvas.style.position = 'absolute';
      this.canvas.style.left = '';
      this.canvas.style.top = '';
      this.canvas.style.width = '';
      this.canvas.style.height = '';
    } else {
      // Switching to desktop: initialize dock manager
      await this.setupDesktopDock();
    }

    this.panels.forEach(panel => {
      panel.updateLayout(this.isMobile);
    });

    this.lightshow.updateLayout(this.isMobile);

    if (this.isMobile && this.panels.length > 0) {
      this.setActiveTab(this.panels[0].panel.id);
    }
  }

  setActiveTab(panelId) {
    const panelContentContainer = document.querySelector('.mobile-panel-content');

    let activePanel = this.panels.find(panel => panel.panel.id === panelId);
    if (activePanel && typeof activePanel.canOpen === 'function' && !activePanel.canOpen()) {
      return;
    }

    if (this.activePanelId) {
      const oldPanel = this.panels.find(panel => panel.panel.id === this.activePanelId);
      if (oldPanel && typeof oldPanel.onInactive === 'function') {
        oldPanel.onInactive();
      }
    }

    this.panels.forEach(panel => {
      const isActive = panel.panel.id === panelId;
      if (isActive) {
        // Ensure only the active panel is visible and takes full height
        panel.panel.style.display = '';
        panel.panel.style.visibility = 'visible';
      } else {
        // Hide all other panels
        panel.panel.style.display = 'none';
        panel.panel.style.visibility = 'hidden';
      }
    });

    // Update the active state of the tab buttons
    const tabButtons = document.querySelectorAll('.mobile-tab-button');
    tabButtons.forEach(button => {
      button.classList.toggle('active', button.dataset.panelId === panelId);
    });

    activePanel = this.panels.find(panel => panel.panel.id === panelId);
    if (activePanel && typeof activePanel.onActive === 'function') {
      activePanel.onActive();
    }

    // Track the current active panel ID
    this.activePanelId = panelId;
  }

  importModeDataFromUrl() {
    const urlParams = new URLSearchParams(window.location.search);
    const encodedData = urlParams.get('import') || urlParams.get('data');

    if (encodedData) {
      // Remove import params from URL so a refresh doesn't re-import
      urlParams.delete('import');
      urlParams.delete('data');
      const newUrl = urlParams.toString()
        ? `${window.location.pathname}?${urlParams}${window.location.hash}`
        : `${window.location.pathname}${window.location.hash}`;
      history.replaceState({}, '', newUrl);

      this._importingFromUrl = true;
      this.modesPanel.importModeFromLink(encodedData);
      setTimeout(() => { this._importingFromUrl = false; }, 5000);
    }
  }

  async getLatestFirmwareVersions(device) {
    let latestFirmwareVersions;
    // detect local server and return fake data
    if (this.isLocalServer) {
      console.log("Detected local server! Using fake version data response for comparison...");
      // example result that can be used for debugging:
      latestFirmwareVersions = JSON.parse('{"gloves":{"firmware":{"_id":"6746b9c217de589dbc81c805", "device":"gloves", "version":"1.4.29", "category":"firmware", "fileUrl":"https://lightshow.lol/community/firmwares/VortexEngine-gloves-1.4.29.uf2", "fileSize":178688, "downloadCount":0, "releaseDate":"2024-11-27T06:18:42.708Z", "__v":0}}, "orbit":{"firmware":{"_id":"6746b9d417de589dbc81c807", "device":"orbit", "version":"1.4.31", "category":"firmware", "fileUrl":"https://lightshow.lol/community/firmwares/VortexEngine-orbit-1.4.31.uf2", "fileSize":189440, "downloadCount":0, "releaseDate":"2024-11-27T06:19:00.806Z", "__v":0}}, "handle":{"firmware":{"_id":"6746b9ec17de589dbc81c809", "device":"handle", "version":"1.4.31", "category":"firmware", "fileUrl":"https://lightshow.lol/community/firmwares/VortexEngine-handle-1.4.31.uf2", "fileSize":160768, "downloadCount":0, "releaseDate":"2024-11-27T06:19:24.621Z", "__v":0}}, "duo":{"firmware":{"_id":"674ebd4c17de589dbc81d6d6", "device":"duo", "version":"1.4.32", "category":"firmware", "fileUrl":"https://lightshow.lol/community/firmwares/VortexEngine-duo-1.4.32.bin", "fileSize":31612, "downloadCount":0, "releaseDate":"2024-12-03T08:11:56.380Z", "__v":0}}, "chromadeck":{"firmware":{"_id":"6758db20bc1e490fcc46cffd", "device":"chromadeck", "version":"1.4.34", "category":"firmware", "fileUrl":"https://lightshow.lol/community/firmwares/VortexEngine-chromadeck-1.4.34.zip", "fileSize":233557, "downloadCount":0, "releaseDate":"2024-12-11T00:21:52.767Z", "__v":0}}, "spark":{"firmware":{"_id":"6757fc1cbc1e490fcc46ceaf", "device":"spark", "version":"1.4.36", "category":"firmware", "fileUrl":"https://lightshow.lol/community/firmwares/VortexEngine-spark-1.4.36.zip", "fileSize":229031, "downloadCount":0, "releaseDate":"2024-12-10T08:30:20.822Z", "__v":0}}, "desktop":{"editor":{"_id":"66c3f4b5ec075d0abbdf3bb3", "device":"desktop", "version":"1.0.1.2", "category":"editor", "fileUrl":"https://lightshow.lol/community/firmwares/VortexEditor-desktop-1.0.1.2.exe", "fileSize":978432, "downloadCount":0, "releaseDate":"2024-08-20T01:43:17.125Z", "__v":0}, "library":{"_id":"6746b96817de589dbc81c7ff", "device":"desktop", "version":"1.4.34", "category":"library", "fileUrl":"https://lightshow.lol/community/firmwares/VortexDesktopLibrary-desktop-1.4.34.zip", "fileSize":9103976, "downloadCount":0, "releaseDate":"2024-11-27T06:17:12.475Z", "__v":0}}}');
    } else {
      // fetch the firmware versions from vortex community
      const response = await fetch(communityUrl('/community/downloads/json'));
      latestFirmwareVersions = await response.json();
    }
    if (!device) {
      return latestFirmwareVersions;
    }
    return latestFirmwareVersions[device.toLowerCase()];
  }

  // TODO: maybe move this function to UpdatePanel.js not sure
  async checkVersion(device, version) {
    // the results are lowercased
    if (!device.length) {
      console.log("Missing device for comparison, checking devicePanel...");
      device = this.devicePanel.selectedDevice;
      if (!device.length) {
        console.log("Missing device for comparison, devicePanel and port device empty");
        // not connected?
        return;
      }
    }
    // this can happen if the update panel is forced open with Insert
    if (!version) {
      console.log("Missing version for comparison, using 1.0.0...");
      version = '1.0.0';
    }

    // Fetch the latest firmware versions from vortex.community
    const deviceVersions = await this.getLatestFirmwareVersions(device);
    if (!deviceVersions) {
      console.log("Missing latest firmware version info");
      return;
    }
    const latestVersion = deviceVersions.firmware.version;
    const downloadUrl = deviceVersions.firmware.fileUrl;
    console.log(`Comparing ${latestVersion} with ${downloadUrl} for ${device}...`);
    this.updatePanel.displayFirmwareUpdateInfo(device, version, latestVersion, downloadUrl);
  }

  async pushToDevice() {
    if (!this.vortexPort.isActive()) {
      Notification.failure("Please connect a device first");
      return;
    }
    if (this.chromalinkPanel && this.chromalinkPanel.isConnected) {
      await this.chromalinkPanel.pushModes(this.lightshow.vortexLib, this.lightshow.vortex);
    } else {
      await this.vortexPort.pushToDevice(this.lightshow.vortexLib, this.lightshow.vortex);
      Notification.success("Successfully pushed save");
    }
  }

  async pullFromDevice() {
    if (!this.vortexPort.isActive()) {
      Notification.failure("Please connect a device first");
      return;
    }
    if (this.chromalinkPanel && this.chromalinkPanel.isConnected) {
      await this.chromalinkPanel.pullModes(this.lightshow.vortexLib, this.lightshow.vortex);
    } else {
      await this.vortexPort.pullFromDevice(this.lightshow.vortexLib, this.lightshow.vortex);
      Notification.success("Successfully pulled save");
    }
    this.modesPanel.refreshModeList();
  }

  async transmitVL() {
    if (!this.vortexPort.isActive()) {
      Notification.failure("Please connect a device first");
      return;
    }
    await this.vortexPort.transmitVL(this.lightshow.vortexLib, this.lightshow.vortex);
  }

  async listenVL() {
    if (!this.vortexPort.isActive()) {
      Notification.failure("Please connect a device first");
      return;
    }
    await this.vortexPort.listenVL(this.lightshow.vortexLib, this.lightshow.vortex);
    this.modesPanel.refreshModeList();
  }

  async demoColorOnDevice(color) {
    try {
      if (!this.vortexPort.isTransmitting && this.vortexPort.isActive()) {
        await this.vortexPort.demoColor(this.lightshow.vortexLib, this.lightshow.vortex, color);
      }
    } catch (error) {
      Notification.failure("Failed to demo color (" + error + ")");
    }
  }

  async demoModeOnDevice() {
    try {
      let tries = 0;
      // this is often used right after performing some operations and in
      // practice it was found that the operation could take time and this
      // could fire in another handler/thread and it would fail. By simply
      // waiting for about a second it ensures the other operations can pass
      // and then the mode is rendered afterward. A proper queue is needed.
      while (this.vortexPort.isTransmitting || !this.vortexPort.isActive()) {
        if (tries++ > 10) {
          // failure
          console.log("Failed to demo mode, waited 10 delays...");
          return;
        }
        await this.sleep(100);
      }
      // demo the mode
      await this.vortexPort.demoCurMode(this.lightshow.vortexLib, this.lightshow.vortex);
    } catch (error) {
      Notification.failure("Failed to demo mode (" + error + ")");
    }
  }

  showHelpPopup(url = wikiUrl('/lightshow-lol/'), title = 'Help') {
    const existing = document.querySelector('.help-popup-overlay');
    if (existing) (existing._close || (() => existing.remove()))();

    const overlay = document.createElement('div');
    overlay.className = 'help-popup-overlay';

    const popup = document.createElement('div');
    popup.className = 'help-popup';

    const header = document.createElement('div');
    header.className = 'help-popup-header';
    header.innerHTML = `<span>${title}</span><span class="help-popup-close">&times;</span>`;

    const iframe = document.createElement('iframe');
    iframe.src = url;
    iframe.style.cssText = 'flex:1;width:100%;border:none;background:#1e1e1e;';
    iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
    iframe.addEventListener('load', () => {
      iframe.style.opacity = '1';
    });

    popup.appendChild(header);
    popup.appendChild(iframe);
    overlay.appendChild(popup);
    document.body.appendChild(overlay);

    // Esc closes the popup. Listen in the capture phase and stop the event so
    // nothing underneath (e.g. the tutorial, which also closes on Esc) reacts.
    const close = () => {
      overlay.remove();
      document.removeEventListener('keydown', onKey, true);
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      close();
    };
    document.addEventListener('keydown', onKey, true);
    overlay._close = close;
    header.querySelector('.help-popup-close').onclick = close;
    // after clicking into the page, keys go to the iframe; catch Esc there too
    // (only possible when the wiki is served from the same origin)
    iframe.addEventListener('load', () => {
      try { iframe.contentWindow.addEventListener('keydown', onKey, true); } catch { /* cross-origin */ }
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });
  }

  _showUndoLog(description, type) {
    const container = document.getElementById('undoLogContainer') || (() => {
      const el = document.createElement('div');
      el.id = 'undoLogContainer';
      el.style.cssText = 'position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:10000;display:flex;flex-direction:column-reverse;align-items:center;gap:4px;pointer-events:none';
      document.body.appendChild(el);
      return el;
    })();
    const el = document.createElement('div');
    el.textContent = (type === 'undo' ? '↩ ' : '↪ ') + description;
    el.style.cssText = 'color:#ccc;font-size:16px;font-family:sans-serif;opacity:1;text-shadow:0 0 6px #000';
    container.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.transition = 'opacity 2.5s ease';
      el.style.opacity = '0';
    }));
    setTimeout(() => el.remove(), 5000);
  }
}

async function boot() {
  try {
    const vortexLib = await VortexLib();
    const vortexEditor = new VortexEditor(vortexLib);
    await vortexEditor.initialize();
    vortexEditor.watchViewportSize();
  } catch (error) {
    console.error('Error initializing Vortex:', error);
  }
}

(function start() {
  // If the page is already loaded (or interactive), run immediately.
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    boot();
    return;
  }

  // Otherwise wait for DOM (not full load of images/fonts/etc).
  document.addEventListener('DOMContentLoaded', () => {
    boot();
  }, { once: true });
})();
