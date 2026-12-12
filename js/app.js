/**
 * Main Application Controller
 * Orchestrates Model, View (Renderer), Simulator, Code Generator, and User Interactions.
 */

import { FlowchartModel } from './model.js';
import { FlowchartRenderer } from './renderer.js';
import { TurtleRenderer } from './turtle.js';
import { Simulator } from './simulator.js';
import { Evaluator } from './evaluator.js';
import { validateDeclareNames, validateIdentifier, validateTargetVariable } from './validator.js';
import { CodeGenerator } from './codegen.js';
import { i18n } from './i18n.js';
import { examples, getLocalizedProgram, localizeProgramInPlace, translatePresetString } from './examples.js';

class App {
  constructor() {
    this.model = new FlowchartModel();
    this.simulator = new Simulator(this.model);
    this.svgElement = document.getElementById('flowchart-svg');
    this.renderer = new FlowchartRenderer(this.svgElement, this.model, this.simulator);
    this.turtleRenderer = new TurtleRenderer(document.getElementById('turtle-svg'));

    this.currentCodeLang = 'python';
    this.pendingInsertInfo = null;
    this.editingNodeId = null;
    this.copiedNode = null;
    this.MAX_CONSOLE_LINES = 2000;

    this.init();
  }

  init() {
    this.loadSavedState();
    this.setupSimulatorEvents();
    this.setupRendererEvents();
    this.setupUIEvents();
    this.setupModals();
    this.setupPresets();
    this.setupLanguage();
    this.setupTheme();

    // Initial render & sync
    this.renderer.render();
    setTimeout(() => {
      const isBlank = this.model.program.nodes.length <= 2 && this.model.getFunctions().length === 0;
      if (isBlank) {
        this.renderer.resetZoom();
      } else {
        this.renderer.fitToScreen();
      }
    }, 100);
    this.renderFunctionBar();
    this.updateCodeView();
    this.updateWatchTable();
    this.updateUndoRedoButtons();
    this.turtleRenderer.render(this.simulator.turtle);
    this.renderVirtualFiles(this.simulator.getVirtualFilesSnapshot());
    this.clearConsole();

    // Model listener for auto-updates
    this.model.subscribe(() => {
      this.renderFunctionBar();
      this.renderer.render();
      this.updateCodeView();
      this.updateUndoRedoButtons();
      this.saveState();
    });
  }

  // --- LOCAL STORAGE PERSISTENCE ---
  saveState() {
    try {
      localStorage.setItem('flowchart_sim_autosave', this.model.toJSON());
    } catch (e) {
      console.warn('Could not save to localStorage', e);
    }
  }

  loadSavedState() {
    try {
      const saved = localStorage.getItem('flowchart_sim_autosave');
      if (saved) {
        this.model.loadJSON(saved);
        return;
      }
    } catch (e) {
      console.warn('Could not load from localStorage', e);
    }
    // Start with a blank flowchart (Start -> End) if no saved state exists
    this.model.program = this.model.createDefaultProgram();
  }

  // --- SIMULATOR EVENT HOOKS ---
  setupSimulatorEvents() {
    const btnRun = document.getElementById('btn-run');
    const btnPause = document.getElementById('btn-pause');
    const btnStep = document.getElementById('btn-step');
    const btnStop = document.getElementById('btn-stop');

    this.simulator.onStatusChange = (status) => {
      const statusBar = document.getElementById('console-status-bar');
      if (status === 'running') {
        btnRun.style.display = 'none';
        btnPause.style.display = 'inline-flex';
        if (statusBar) statusBar.textContent = i18n.t('runningStatus');
      } else {
        btnRun.style.display = 'inline-flex';
        btnPause.style.display = 'none';
      }

      if (status === 'finished') {
        this.appendConsoleLine(i18n.t('runFinished'), 'console-line-system');
        this.showToast(i18n.t('runFinished'));
        if (statusBar) statusBar.textContent = i18n.t('finishedStatus');
      } else if (status === 'idle') {
        if (statusBar) statusBar.textContent = i18n.t('readyStatus');
      } else if (status === 'paused') {
        if (statusBar) statusBar.textContent = i18n.t('pause');
      } else if (status === 'error') {
        if (statusBar) statusBar.textContent = i18n.t('errorTitle');
      }
    };

    this.simulator.onNodeHighlight = (nodeId) => {
      this.renderer.setActiveNode(nodeId);
      this.highlightCodeLine(nodeId);
    };

    this.simulator.onTurtleUpdate = (state) => {
      this.turtleRenderer.render(state);
      const hud = document.getElementById('turtle-hud');
      if (hud) {
        const heading = Math.round(((state.angle + 90) % 360 + 360) % 360);
        hud.textContent = `(${Math.round(state.x)}, ${Math.round(-state.y)}) • ${heading}°`;
      }
      if (state.segments.length > 0 && window.innerWidth > 768) {
        this.switchSidebarTab('runtime');
      }
    };

    this.simulator.onFilesUpdate = (files) => {
      this.renderVirtualFiles(files);
    };

    this.simulator.onFunctionSwitch = (fnId) => {
      if (this.model.activeFunctionId !== fnId) {
        this.model.activeFunctionId = fnId;
        this.renderFunctionBar();
        this.renderer.render();
        this.renderer.fitToScreen();
      }
    };

    this.simulator.onVariableUpdate = () => {
      this.updateWatchTable();
    };

    this.simulator.onOutput = (text, newline) => {
      this.appendConsoleOutput(text, newline !== false);
      this.ensureConsoleVisibleOnMobile();
    };

    this.simulator.onOutputBatch = (batch) => {
      this.appendConsoleOutputsBatch(batch);
      this.ensureConsoleVisibleOnMobile();
    };

    this.simulator.onClearConsole = () => {
      this.clearConsole();
    };

    this.simulator.onInputRequest = (varName, promptText, callback, varType) => {
      this.activateConsoleInput(varName, promptText, callback, varType);
    };

    this.simulator.onError = (errorMsg, nodeId) => {
      this.appendConsoleLine(`❌ ${i18n.t('errorPrefix')}: ${errorMsg}`, 'console-line-err');
      this.showErrorModal(errorMsg);
      if (nodeId) {
        this.renderer.setActiveNode(nodeId);
      }
    };
  }

  // --- RENDERER EVENT HOOKS ---
  setupRendererEvents() {
    // Click on node opens Edit dialog
    this.renderer.onNodeClick = (nodeId) => {
      this.openEditNodeModal(nodeId);
    };

    // Click on '+' button opens Add Shape dialog
    this.renderer.onAddClick = (insertInfo) => {
      this.pendingInsertInfo = insertInfo;
      this.openModal('modal-add-shape');
    };

    // Breakpoint toggle
    this.renderer.onBreakpointToggle = (nodeId) => {
      this.simulator.toggleBreakpoint(nodeId);
      this.renderer.render();
    };

    // Live zoom percentage badge
    this.renderer.onZoomChange = (scale) => {
      const badge = document.getElementById('zoom-level-badge');
      if (badge) badge.textContent = `${Math.round(scale * 100)}%`;
    };
  }

  updateUndoRedoButtons() {
    const btnUndo = document.getElementById('btn-undo');
    const btnRedo = document.getElementById('btn-redo');
    const canUndo = this.model.canUndo();
    const canRedo = this.model.canRedo();
    if (btnUndo) btnUndo.disabled = !canUndo;
    if (btnRedo) btnRedo.disabled = !canRedo;

    const menuUndo = document.querySelector('[data-more-action="undo"]');
    const menuRedo = document.querySelector('[data-more-action="redo"]');
    if (menuUndo) menuUndo.disabled = !canUndo;
    if (menuRedo) menuRedo.disabled = !canRedo;
  }

  performUndo() {
    if (this.model.undo()) {
      this.simulator.reset();
      this.resetPendingInput();
      this.showToast(i18n.t('toastUndone'));
    }
  }

  performRedo() {
    if (this.model.redo()) {
      this.simulator.reset();
      this.resetPendingInput();
      this.showToast(i18n.t('toastRedone'));
    }
  }

  // --- UI CONTROLS & SHORTCUTS ---
  setupUIEvents() {
    const btnRun = document.getElementById('btn-run');
    const btnPause = document.getElementById('btn-pause');
    const btnStep = document.getElementById('btn-step');
    const btnStop = document.getElementById('btn-stop');
    const speedSlider = document.getElementById('speed-slider');

    // Run
    btnRun.addEventListener('click', () => {
      if (this.simulator.status === 'paused') {
        this.simulator.resume();
      } else {
        this.simulator.start(true);
      }
    });

    // Pause
    btnPause.addEventListener('click', () => {
      this.simulator.pause();
    });

    // Step
    btnStep.addEventListener('click', () => {
      this.simulator.step();
    });

    // Stop / Reset
    btnStop.addEventListener('click', () => {
      this.simulator.reset();
      this.resetPendingInput();
      this.updateWatchTable();
    });

    // Speed Slider (far right = 0ms Instant/Turbo batch mode)
    if (speedSlider) {
      const speedBadge = document.getElementById('speed-mode-badge');
      const applySpeed = () => {
        const val = parseInt(speedSlider.value, 10);
        const maxVal = parseInt(speedSlider.max, 10) || 1250;
        const delay = Math.max(0, maxVal - val);
        this.simulator.setSpeed(delay);
        if (speedBadge) {
          speedBadge.textContent = delay === 0 ? '⚡' : '';
          speedBadge.title = delay === 0
            ? (i18n.currentLang === 'th' ? 'โหมดรันทันที (เร็วสุด)' : 'Instant execution mode')
            : '';
        }
      };
      applySpeed();
      speedSlider.addEventListener('input', applySpeed);
    }

    // Zoom Controls
    document.getElementById('btn-zoom-in').addEventListener('click', () => this.renderer.zoomIn());
    document.getElementById('btn-zoom-out').addEventListener('click', () => this.renderer.zoomOut());
    document.getElementById('btn-zoom-fit').addEventListener('click', () => this.renderer.fitToScreen());
    document.getElementById('btn-zoom-reset').addEventListener('click', () => this.renderer.resetZoom());
    const zoomBadge = document.getElementById('zoom-level-badge');
    if (zoomBadge) zoomBadge.addEventListener('click', () => this.renderer.resetZoom());

    // Undo / Redo Buttons
    const btnUndo = document.getElementById('btn-undo');
    const btnRedo = document.getElementById('btn-redo');
    if (btnUndo) btnUndo.addEventListener('click', () => this.performUndo());
    if (btnRedo) btnRedo.addEventListener('click', () => this.performRedo());

    // Compact / Mobile More Menu Dropdown
    const btnMore = document.getElementById('btn-mobile-more');
    const moreDropdown = document.getElementById('mobile-more-dropdown');
    if (btnMore && moreDropdown) {
      btnMore.addEventListener('click', (e) => {
        e.stopPropagation();
        moreDropdown.classList.toggle('open');
      });
      document.addEventListener('click', (e) => {
        if (!moreDropdown.contains(e.target) && e.target !== btnMore) {
          moreDropdown.classList.remove('open');
        }
      });
      moreDropdown.querySelectorAll('.more-menu-item').forEach(item => {
        item.addEventListener('click', () => {
          const action = item.getAttribute('data-more-action');
          moreDropdown.classList.remove('open');
          if (action === 'undo') this.performUndo();
          else if (action === 'redo') this.performRedo();
          else if (action === 'new') document.getElementById('btn-new').click();
          else if (action === 'open') document.getElementById('btn-open').click();
          else if (action === 'save') document.getElementById('btn-save').click();
          else if (action === 'export') document.getElementById('btn-export-img').click();
          else if (action === 'export-svg') document.getElementById('btn-export-svg').click();
          else if (action === 'help') this.openModal('modal-help');
        });
      });
    }

    // Draggable Sidebar Resizer (Desktop & Tablet)
    this.setupSidebarResizer();

    // Responsive window resize handler (re-fits flowchart cleanly across screen sizes/rotations)
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      const sidebar = document.getElementById('sidebar');
      if (window.innerWidth > 768 && sidebar) {
        sidebar.classList.remove('mobile-open');
      }
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        this.renderer.fitToScreen();
      }, 120);
    });

    // New Flowchart (custom confirmation dialog)
    document.getElementById('btn-new').addEventListener('click', async () => {
      const ok = await this.showConfirmModal(i18n.t('confirmNew'));
      if (ok) {
        this.simulator.reset();
        this.resetPendingInput();
        this.model.clear();
        this.clearConsole();
        this.renderer.resetZoom();
        this.showToast(i18n.t('toastNewCreated'));
      }
    });

    // Save Flowchart to JSON file
    document.getElementById('btn-save').addEventListener('click', () => {
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(this.model.toJSON());
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', `flowchart_${Date.now()}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      this.showToast(i18n.t('savedSuccess'));
    });

    // Open Flowchart from JSON file
    const fileInput = document.getElementById('file-input');
    document.getElementById('btn-open').addEventListener('click', () => {
      fileInput.click();
    });

    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const success = this.model.loadJSON(event.target.result, true);
          if (success) {
            this.simulator.reset();
            this.resetPendingInput();
            this.clearConsole();
            this.renderer.fitToScreen();
            this.showToast(i18n.t('importedSuccess'));
          } else {
            const detail = this.model.lastLoadError ? ` (${this.model.lastLoadError})` : '';
            this.showToast(`${i18n.t('importError')}${detail}`, true);
          }
        } catch (err) {
          this.showToast(i18n.t('importError'), true);
        }
      };
      reader.readAsText(file);
      fileInput.value = '';
    });

    // Export to PNG Image
    document.getElementById('btn-export-img').addEventListener('click', async () => {
      try {
        const dataUrl = await this.renderer.exportToPNG(2);
        const downloadAnchor = document.createElement('a');
        downloadAnchor.setAttribute('href', dataUrl);
        downloadAnchor.setAttribute('download', `flowchart_${Date.now()}.png`);
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
        this.showToast(i18n.t('exportSuccess'));
      } catch (err) {
        console.error('Export PNG failed', err);
        this.showToast(i18n.t('exportFailed'), true);
      }
    });

    // Export to Vector SVG
    const btnExportSvg = document.getElementById('btn-export-svg');
    if (btnExportSvg) {
      btnExportSvg.addEventListener('click', () => {
        try {
          const svgStr = this.renderer.exportToSVG();
          const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `flowchart_${Date.now()}.svg`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          this.showToast(i18n.t('exportSvgSuccess'));
        } catch (err) {
          console.error('Export SVG failed', err);
          this.showToast(i18n.t('exportFailed'), true);
        }
      });
    }

    // Clear Turtle Canvas
    const btnClearTurtle = document.getElementById('btn-clear-turtle');
    if (btnClearTurtle) {
      btnClearTurtle.addEventListener('click', () => {
        this.simulator.resetTurtle();
      });
    }

    // Add New Subroutine / Function
    const btnAddFn = document.getElementById('btn-add-function');
    if (btnAddFn) {
      btnAddFn.addEventListener('click', () => this.openNewFunctionModal());
    }
    const btnCreateFnOk = document.getElementById('btn-create-fn-ok');
    if (btnCreateFnOk) {
      btnCreateFnOk.addEventListener('click', () => this.createNewFunction());
    }

    // Clear Console
    document.getElementById('btn-clear-console').addEventListener('click', () => {
      this.clearConsole();
    });

    // Console Input Submit Form
    const consoleForm = document.getElementById('console-form');
    const consoleInput = document.getElementById('console-input-field');
    consoleForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = consoleInput.value;
      if (this.currentInputResolver) {
        const resolver = this.currentInputResolver;
        this.currentInputResolver = null;
        this.pendingInputVar = null;
        this.pendingInputPrompt = null;
        this.pendingInputType = null;
        this.appendConsoleLine(`${val}`, 'console-line-in');
        consoleInput.value = '';
        consoleInput.placeholder = i18n.t('consolePlaceholder');
        const statusBar = document.getElementById('console-status-bar');
        if (statusBar) statusBar.textContent = i18n.t('runningStatus');
        resolver(val);
      }
    });

    // Copy Console Content
    const btnCopyConsole = document.getElementById('btn-copy-console');
    if (btnCopyConsole) {
      btnCopyConsole.addEventListener('click', () => {
        const consoleEl = document.getElementById('console-output');
        if (consoleEl) {
          navigator.clipboard.writeText(consoleEl.innerText).then(() => {
            this.showToast(i18n.t('copied'));
          });
        }
      });
    }

    // Sidebar Tab Switching
    document.querySelectorAll('.sidebar-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const tabName = tab.getAttribute('data-tab');
        this.switchSidebarTab(tabName);
      });
    });

    // Code Language Selection
    document.querySelectorAll('.lang-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.lang-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentCodeLang = btn.getAttribute('data-lang');
        this.updateCodeView();
      });
    });

    // Copy Code Button
    document.getElementById('btn-copy-code').addEventListener('click', () => {
      const codeText = CodeGenerator.generate(this.model.program, this.currentCodeLang);
      navigator.clipboard.writeText(codeText).then(() => {
        this.showToast(i18n.t('copied'));
      });
    });

    // Download Source Code File Button
    const btnDownloadCode = document.getElementById('btn-download-code');
    if (btnDownloadCode) {
      btnDownloadCode.addEventListener('click', () => {
        const extMap = {
          python: 'py',
          pseudocode: 'txt',
          cpp: 'cpp',
          csharp: 'cs',
          java: 'java',
          php: 'php',
          javascript: 'js'
        };
        const ext = extMap[this.currentCodeLang] || 'txt';
        const codeText = CodeGenerator.generate(this.model.program, this.currentCodeLang);
        const blob = new Blob([codeText], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `flowchart_program.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        this.showToast(i18n.t('toastCodeDownloaded'));
      });
    }

    // Mobile Bottom Navigation View Switching
    document.querySelectorAll('.mobile-nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const view = btn.getAttribute('data-mobile-view');
        this.switchMobileView(view);
      });
    });

    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      // Escape: Close active modals & dropdowns
      if (e.key === 'Escape') {
        const moreDropdown = document.getElementById('mobile-more-dropdown');
        if (moreDropdown) moreDropdown.classList.remove('open');
        this.closeAllModals();
        return;
      }

      // Do not trigger canvas shortcuts while any modal is open
      const hasOpenModal = document.querySelector('.modal-overlay.active') !== null;
      if (hasOpenModal) return;

      const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

      // Undo (Ctrl+Z / Cmd+Z) & Redo (Ctrl+Y / Ctrl+Shift+Z / Cmd+Shift+Z)
      if (!isTyping && (e.ctrlKey || e.metaKey)) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          this.performUndo();
          return;
        }
        if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault();
          this.performRedo();
          return;
        }
      }

      // F5: Run
      if (e.key === 'F5') {
        e.preventDefault();
        btnRun.click();
      }
      // F10: Step
      if (e.key === 'F10') {
        e.preventDefault();
        btnStep.click();
      }
    });
  }

  setupSidebarResizer() {
    const resizer = document.getElementById('sidebar-resizer');
    const sidebar = document.getElementById('sidebar');
    if (!resizer || !sidebar) return;

    let dragging = false;

    const onMove = (clientX) => {
      if (!dragging) return;
      const newWidth = Math.max(280, Math.min(680, window.innerWidth - clientX));
      sidebar.style.width = `${newWidth}px`;
    };

    resizer.addEventListener('mousedown', (e) => {
      e.preventDefault();
      dragging = true;
      resizer.classList.add('dragging');
      document.body.style.cursor = 'col-resize';
    });

    window.addEventListener('mousemove', (e) => onMove(e.clientX));
    window.addEventListener('mouseup', () => {
      if (dragging) {
        dragging = false;
        resizer.classList.remove('dragging');
        document.body.style.cursor = '';
      }
    });

    resizer.addEventListener('dblclick', () => {
      sidebar.style.width = '';
    });
  }

  // --- MODALS & FORMS ---
  setupModals() {
    // Close modal triggers
    document.querySelectorAll('[data-close-modal]').forEach(el => {
      el.addEventListener('click', () => {
        this.closeAllModals();
      });
    });

    // Backdrop click closes modal
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          this.closeAllModals();
        }
      });
    });

    // Add Shape selections
    document.querySelectorAll('.shape-card').forEach(card => {
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        const shapeType = card.getAttribute('data-shape');
        if (!shapeType) return;

        // Fallback if pendingInsertInfo was somehow lost: insert before 'end' or after 'start'
        if (!this.pendingInsertInfo) {
          const endNode = this.model.program.nodes.find(n => n.type === 'end');
          this.pendingInsertInfo = {
            targetId: endNode ? endNode.id : this.model.program.nodes[0].id,
            location: endNode ? 'before' : 'after'
          };
        }

        const newNode = FlowchartModel.createNode(shapeType);
        const success = this.model.insertAt(this.pendingInsertInfo, newNode);
        this.closeAllModals();

        if (success) {
          this.renderer.render();
          this.showToast(i18n.t('toastInserted').replace('{shape}', i18n.shapeLabel(shapeType)));
        }
      });
    });

    // Paste Shape from Clipboard inside Add Shape modal
    const pasteBtn = document.getElementById('fg-btn-paste');
    if (pasteBtn) {
      pasteBtn.addEventListener('click', () => {
        const isTh = i18n.currentLang === 'th';
        if (!this.copiedNode) {
          this.showToast(isTh ? 'ยังไม่มีสัญลักษณ์ในคลิปบอร์ด (คลิกสัญลักษณ์แล้วกด "คัดลอก" ก่อน)' : 'Clipboard is empty (click a shape and choose Copy first).');
          return;
        }
        if (!this.pendingInsertInfo) {
          const endNode = this.model.program.nodes.find(n => n.type === 'end');
          this.pendingInsertInfo = {
            targetId: endNode ? endNode.id : this.model.program.nodes[0].id,
            location: endNode ? 'before' : 'after'
          };
        }
        const cloned = FlowchartModel.cloneNode(this.copiedNode);
        const success = this.model.insertAt(this.pendingInsertInfo, cloned);
        this.closeAllModals();
        if (success) {
          this.renderer.render();
          this.showToast(isTh
            ? `วางสัญลักษณ์ "${i18n.shapeLabel(cloned.type)}" เรียบร้อยแล้ว`
            : `Pasted "${i18n.shapeLabel(cloned.type)}" shape`);
        }
      });
    }

    // Breakpoint info / toggle from popup
    const bpBtn = document.getElementById('fg-btn-breakpoint-help');
    if (bpBtn) {
      bpBtn.addEventListener('click', () => {
        if (this.pendingInsertInfo && this.pendingInsertInfo.targetId) {
          this.simulator.toggleBreakpoint(this.pendingInsertInfo.targetId);
          this.renderer.render();
          this.closeAllModals();
          this.showToast(i18n.t('toastBreakpointSet'));
        } else {
          this.showToast(i18n.t('toastBreakpointTip'));
        }
      });
    }

    // Save Node Edit
    document.getElementById('btn-save-node').addEventListener('click', () => {
      this.saveNodeEdit();
    });

    // Copy Node to Clipboard
    const copyNodeBtn = document.getElementById('btn-copy-node');
    if (copyNodeBtn) {
      copyNodeBtn.addEventListener('click', () => {
        if (this.editingNodeId) {
          const found = this.model.findNode(this.editingNodeId);
          if (found) {
            this.copiedNode = FlowchartModel.cloneNode(found.node);
            const isTh = i18n.currentLang === 'th';
            this.showToast(isTh
              ? `คัดลอกสัญลักษณ์ "${i18n.shapeLabel(found.node.type)}" แล้ว`
              : `Copied "${i18n.shapeLabel(found.node.type)}" shape`);
          }
        }
      });
    }

    // Delete Node
    document.getElementById('btn-delete-node').addEventListener('click', () => {
      if (this.editingNodeId) {
        this.model.deleteNode(this.editingNodeId);
        this.closeAllModals();
        this.showToast(i18n.t('toastDeleted'));
      }
    });

    // Help Button & Developer Credit Pill
    document.getElementById('btn-help').addEventListener('click', () => {
      this.openModal('modal-help');
    });
    const devCreditPill = document.getElementById('dev-credit-pill');
    if (devCreditPill) {
      devCreditPill.addEventListener('click', () => {
        this.openModal('modal-help');
      });
    }

    // Presets Button
    document.getElementById('btn-presets').addEventListener('click', () => {
      this.openModal('modal-presets');
    });
  }

  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.inert = false;
    modal.removeAttribute('aria-hidden');
    modal.classList.add('active');
  }

  closeAllModals() {
    document.querySelectorAll('.modal-overlay').forEach(m => {
      m.classList.remove('active');
      m.inert = true;
      m.setAttribute('aria-hidden', 'true');
    });
    this.pendingInsertInfo = null;
    this.editingNodeId = null;
  }

  // Open Edit Node Modal with original educational copy and tailored form controls
  openEditNodeModal(nodeId) {
    const found = this.model.findNode(nodeId);
    if (!found) return;

    const node = found.node;
    if (node.type === 'start' || node.type === 'end') {
      return; // Start & End nodes don't need editing
    }

    this.editingNodeId = nodeId;
    const isTh = i18n.currentLang === 'th';
    const titleEl = document.getElementById('edit-modal-title');
    const badgeEl = document.getElementById('edit-modal-badge');
    const descEl = document.getElementById('edit-modal-desc');
    const bodyEl = document.getElementById('edit-modal-body');

    let titleText = isTh ? 'แก้ไขคุณสมบัติ' : 'Edit Properties';
    let badgeHtml = '';
    let descText = '';
    let formHtml = '';

    switch (node.type) {
      case 'declare':
        titleText = isTh ? 'ตั้งค่าการประกาศตัวแปร' : 'Variable Declaration';
        badgeHtml = `<div class="fg-dlg-badge-declare">${isTh ? 'ประกาศ' : 'Declare'}</div>`;
        descText = isTh
          ? 'จองพื้นที่หน่วยความจำสำหรับตัวแปรหรืออาร์เรย์ก่อนนำไปใช้งาน (ประกาศหลายชื่อพร้อมกันได้โดยคั่นด้วยเครื่องหมายจุลภาค ,)'
          : 'Reserve one or more variables or arrays in memory before using them (separate multiple names with commas).';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'ชื่อตัวแปร:' : 'Variable Names:'}</label>
            <input type="text" id="edit-dec-name" class="fg-form-input" value="${this.escapeHtml(node.data.name)}" placeholder="${isTh ? 'เช่น x, sum, total_price' : 'e.g. x, sum, total_price'}" autofocus required>
            <div class="fg-form-hint">${isTh ? 'ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ (A-Z, a-z), ตัวเลข (0-9) หรือ _ เท่านั้น ห้ามขึ้นต้นด้วยตัวเลข ห้ามภาษาไทย และห้ามซ้ำคำสงวน' : 'Use English letters (A-Z, a-z), digits (0-9), or _ only. Cannot start with a digit or use reserved keywords.'}</div>
          </div>
          <div class="fg-form-group" style="margin-top: 14px;">
            <label class="fg-form-label">${isTh ? 'ชนิดข้อมูล:' : 'Data Type:'}</label>
            <div class="fg-declare-type-layout">
              <div class="fg-radio-column">
                <label class="fg-radio-label">
                  <input type="radio" name="fg-var-type" value="Integer" ${node.data.varType === 'Integer' ? 'checked' : ''}>
                  <span>${i18n.typeLabel('Integer')}</span>
                </label>
                <label class="fg-radio-label">
                  <input type="radio" name="fg-var-type" value="Real" ${node.data.varType === 'Real' ? 'checked' : ''}>
                  <span>${i18n.typeLabel('Real')}</span>
                </label>
                <label class="fg-radio-label">
                  <input type="radio" name="fg-var-type" value="String" ${node.data.varType === 'String' ? 'checked' : ''}>
                  <span>${i18n.typeLabel('String')}</span>
                </label>
                <label class="fg-radio-label">
                  <input type="radio" name="fg-var-type" value="Boolean" ${node.data.varType === 'Boolean' ? 'checked' : ''}>
                  <span>${i18n.typeLabel('Boolean')}</span>
                </label>
              </div>
              <div class="fg-array-column">
                <label class="fg-checkbox-label">
                  <input type="checkbox" id="edit-dec-isarray" ${node.data.isArray ? 'checked' : ''}>
                  <span>${isTh ? 'ใช้งานแบบอาร์เรย์' : 'Use as Array'}</span>
                </label>
                <div id="edit-dec-arraysize-group" style="margin-top: 10px; ${node.data.isArray ? '' : 'display: none;'}">
                  <label class="fg-form-sublabel">${isTh ? 'จำนวนสมาชิก:' : 'Array Length:'}</label>
                  <input type="text" id="edit-dec-arraysize" class="fg-form-input" style="width: 110px;" value="${this.escapeHtml(node.data.arraySize || '10')}">
                </div>
              </div>
            </div>
          </div>
        `;
        break;

      case 'assign':
        titleText = isTh ? 'ตั้งค่าการคำนวณและกำหนดค่า' : 'Assign Value';
        badgeHtml = `<div class="fg-dlg-badge-assign">${isTh ? 'กำหนด' : 'Assign'}</div>`;
        descText = isTh
          ? 'คำนวณผลลัพธ์จากสูตรหรือนิพจน์ทางขวา แล้วบันทึกค่าลงในตัวแปรปลายทาง'
          : 'Evaluate the expression on the right and store the resulting value in the target variable.';
        formHtml = `
          <div class="fg-assign-layout">
            <div class="fg-assign-var-col">
              <label class="fg-form-label">${isTh ? 'ตัวแปรปลายทาง:' : 'Target Variable:'}</label>
              <input type="text" id="edit-assign-var" class="fg-form-input" value="${this.escapeHtml(node.data.variable)}" autofocus required>
            </div>
            <div class="fg-assign-equal">=</div>
            <div class="fg-assign-expr-col">
              <label class="fg-form-label">${isTh ? 'สูตรหรือนิพจน์:' : 'Expression:'}</label>
              <textarea id="edit-assign-expr" class="fg-form-textarea" rows="4" required>${this.escapeHtml(node.data.expression)}</textarea>
              ${this.renderQuickKeysBar('edit-assign-expr')}
            </div>
          </div>
        `;
        break;

      case 'input':
        titleText = isTh ? 'ตั้งค่าการรับข้อมูลเข้า' : 'Read Input';
        badgeHtml = `<div class="fg-dlg-badge-input"><span>${isTh ? 'ข้อมูลเข้า' : 'Input'}</span></div>`;
        descText = isTh
          ? 'รอรับค่าจากผู้ใช้ผ่านหน้าต่างคอนโซล แล้วนำไปเก็บไว้ในตัวแปรที่เลือก'
          : 'Pause for user input in the console and assign the entered value to the specified variable.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'ชื่อตัวแปรที่รับค่า:' : 'Destination Variable:'}</label>
            <input type="text" id="edit-input-var" class="fg-form-input" value="${this.escapeHtml(node.data.variable)}" autofocus required>
          </div>
        `;
        break;

      case 'output':
        titleText = isTh ? 'ตั้งค่าการแสดงผลข้อมูลออก' : 'Display Output';
        badgeHtml = `<div class="fg-dlg-badge-output"><span>${isTh ? 'ข้อมูลออก' : 'Output'}</span></div>`;
        descText = isTh
          ? 'ประมวลผลข้อความ ตัวแปร หรือสูตรคำนวณ แล้วพิมพ์ผลลัพธ์ลงในคอนโซล'
          : 'Evaluate a text string, variable, or formula and print the result to the console.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'ข้อความหรือนิพจน์ที่ต้องการแสดง:' : 'Output Expression:'}</label>
            <textarea id="edit-output-expr" class="fg-form-textarea" rows="4" placeholder='${isTh ? 'เช่น "สวัสดี" หรือ "ผลรวม = " & sum' : 'e.g. "Hello" or "Sum = " & sum'}' autofocus required>${this.escapeHtml(node.data.expression)}</textarea>
            <div class="fg-form-hint">${isTh ? 'ข้อความต้องใส่เครื่องหมายคำพูดคู่ "..." ครอบเสมอ หากต่อข้อความกับตัวแปรให้ใช้เครื่องหมาย &' : 'Enclose text in double quotes ("..."). Use & to combine text and variables.'}</div>
            ${this.renderQuickKeysBar('edit-output-expr')}
          </div>
          <div class="fg-form-group" style="margin-top: 12px;">
            <label class="fg-checkbox-label">
              <input type="checkbox" id="edit-output-newline" ${node.data.newline !== false ? 'checked' : ''}>
              <span>${isTh ? 'ขึ้นบรรทัดใหม่หลังแสดงผล' : 'Add line break after output'}</span>
            </label>
          </div>
        `;
        break;

      case 'if':
        titleText = isTh ? 'ตั้งค่าการตัดสินใจ (เงื่อนไข)' : 'Conditional Branch';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 104px; height: 48px;"><svg viewBox="0 0 104 48" width="104" height="48"><polygon points="52,2 102,24 52,46 2,24" fill="#ffe4e6" stroke="#e11d48" stroke-width="1.6"/></svg><span class="fg-shape-label" style="color: #881337; font-size: 13px;">${isTh ? 'ถ้า' : 'If'}</span></div>`;
        descText = isTh
          ? 'ตรวจสอบเงื่อนไขที่กำหนด หากผลลัพธ์เป็นจริงจะทำงานฝั่งขวา หากเป็นเท็จจะทำงานฝั่งซ้าย'
          : 'Test a logical condition and direct execution down either the True or False path.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'เงื่อนไขการเปรียบเทียบ:' : 'Condition:'}</label>
            <textarea id="edit-if-cond" class="fg-form-textarea" rows="3" autofocus required>${this.escapeHtml(node.data.condition)}</textarea>
            ${this.renderQuickKeysBar('edit-if-cond', ['==', '!=', '<', '<=', '>', '>=', '&&', '||', '!'])}
          </div>
        `;
        break;

      case 'while':
        titleText = isTh ? 'ตั้งค่าการวนซ้ำแบบตรวจเงื่อนไขก่อน' : 'While Loop';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 104px; height: 36px;"><svg viewBox="0 0 104 36" width="104" height="36"><polygon points="14,2 90,2 102,18 90,34 14,34 2,18" fill="#ffedd5" stroke="#ea580c" stroke-width="1.6"/></svg><span class="fg-shape-label" style="color: #7c2d12; font-size: 13px;">${isTh ? 'ระหว่าง' : 'While'}</span></div>`;
        descText = isTh
          ? 'ทำชุดคำสั่งภายในซ้ำต่อเนื่องตราบเท่าที่เงื่อนไขยังคงเป็นจริง (ตรวจเงื่อนไขก่อนเข้าทำทุกครั้ง)'
          : 'Repeat the enclosed statements as long as the condition holds true (checked before each pass).';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'เงื่อนไขการวนซ้ำ:' : 'Loop Condition:'}</label>
            <textarea id="edit-while-cond" class="fg-form-textarea" rows="3" autofocus required>${this.escapeHtml(node.data.condition)}</textarea>
            ${this.renderQuickKeysBar('edit-while-cond', ['<', '<=', '>', '>=', '==', '!=', '&&', '||'])}
          </div>
        `;
        break;

      case 'for':
        titleText = isTh ? 'ตั้งค่าการวนซ้ำแบบกำหนดจำนวนรอบ' : 'For Loop';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 104px; height: 36px;"><svg viewBox="0 0 104 36" width="104" height="36"><polygon points="14,2 90,2 102,18 90,34 14,34 2,18" fill="#ffedd5" stroke="#ea580c" stroke-width="1.6"/></svg><span class="fg-shape-label" style="color: #7c2d12; font-size: 13px;">${isTh ? 'สำหรับ' : 'For'}</span></div>`;
        descText = isTh
          ? 'วนซ้ำโดยนับค่าตัวแปรตั้งแต่ค่าเริ่มต้นจนถึงค่าสิ้นสุดตามทิศทางและขนาดก้าวที่กำหนด'
          : 'Iterate a counter variable from a start value to an end value by a fixed step.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'ตัวแปรนับรอบ:' : 'Counter Variable:'}</label>
            <input type="text" id="edit-for-var" class="fg-form-input" value="${this.escapeHtml(node.data.variable)}" required>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 10px;">
            <div class="fg-form-group">
              <label class="fg-form-label">${isTh ? 'ค่าเริ่มต้น:' : 'Start:'}</label>
              <input type="text" id="edit-for-start" class="fg-form-input" value="${this.escapeHtml(node.data.start)}" required>
            </div>
            <div class="fg-form-group">
              <label class="fg-form-label">${isTh ? 'ค่าสิ้นสุด:' : 'End:'}</label>
              <input type="text" id="edit-for-end" class="fg-form-input" value="${this.escapeHtml(node.data.end)}" required>
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 10px;">
            <div class="fg-form-group">
              <label class="fg-form-label">${isTh ? 'ทิศทางการนับ:' : 'Direction:'}</label>
              <select id="edit-for-dir" class="fg-form-select">
                <option value="inc" ${node.data.direction !== 'dec' ? 'selected' : ''}>${isTh ? 'เพิ่มขึ้น (+)' : 'Ascending (+)'}</option>
                <option value="dec" ${node.data.direction === 'dec' ? 'selected' : ''}>${isTh ? 'ลดลง (-)' : 'Descending (-)'}</option>
              </select>
            </div>
            <div class="fg-form-group">
              <label class="fg-form-label">${isTh ? 'ขนาดก้าว:' : 'Step:'}</label>
              <input type="text" id="edit-for-step" class="fg-form-input" value="${this.escapeHtml(node.data.step || '1')}" required>
            </div>
          </div>
        `;
        break;

      case 'do':
        titleText = isTh ? 'ตั้งค่าการวนซ้ำแบบทำก่อนตรวจเงื่อนไข' : 'Do-While Loop';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 104px; height: 36px;"><svg viewBox="0 0 104 36" width="104" height="36"><polygon points="14,2 90,2 102,18 90,34 14,34 2,18" fill="#ffedd5" stroke="#ea580c" stroke-width="1.6"/></svg><span class="fg-shape-label" style="color: #7c2d12; font-size: 13px;">${isTh ? 'ทำ' : 'Do'}</span></div>`;
        descText = isTh
          ? 'รันชุดคำสั่งภายในอย่างน้อยหนึ่งรอบก่อน แล้วจึงตรวจเงื่อนไขเพื่อตัดสินใจว่าจะทำซ้ำอีกหรือไม่'
          : 'Run the loop body at least once, then check the condition to decide whether to repeat.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'เงื่อนไขการวนซ้ำ:' : 'Loop Condition:'}</label>
            <textarea id="edit-do-cond" class="fg-form-textarea" rows="3" autofocus required>${this.escapeHtml(node.data.condition)}</textarea>
            ${this.renderQuickKeysBar('edit-do-cond', ['<', '<=', '>', '>=', '==', '!=', '&&', '||'])}
          </div>
        `;
        break;

      case 'call':
        titleText = isTh ? 'ตั้งค่าการเรียกใช้งานฟังก์ชัน' : 'Call Subroutine';
        badgeHtml = `<div class="fg-dlg-badge-call">${isTh ? 'เรียก' : 'Call'}</div>`;
        descText = isTh
          ? 'เรียกใช้ฟังก์ชันหรือโปรแกรมย่อยเพื่อแบ่งการทำงานให้เป็นระบบ'
          : 'Invoke a helper function or subroutine to keep your flowchart modular.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'ชื่อฟังก์ชันหรือคำสั่งที่เรียก:' : 'Subroutine / Function:'}</label>
            <input type="text" id="edit-call-expr" class="fg-form-input" value="${this.escapeHtml(node.data.expression || '')}" placeholder="${isTh ? 'เช่น คำนวณราคา()' : 'e.g. calcTotal()'}" autofocus required>
          </div>
        `;
        break;

      case 'comment':
        titleText = isTh ? 'ตั้งค่าข้อความหมายเหตุ' : 'Note / Comment';
        badgeHtml = `<div class="fg-dlg-badge-comment">${isTh ? 'ข้อคิดเห็น' : 'Comment'}</div>`;
        descText = isTh
          ? 'เพิ่มคำอธิบายประกอบผังงานเพื่อช่วยให้อ่านเข้าใจง่ายขึ้น ไม่มีผลต่อการรันโปรแกรม'
          : 'Attach a human-readable note to explain this step without affecting program execution.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'ข้อความหมายเหตุ:' : 'Note Text:'}</label>
            <textarea id="edit-comment-text" class="fg-form-textarea" rows="4" autofocus>${this.escapeHtml(node.data.text || '')}</textarea>
          </div>
        `;
        break;

      // Turtle Graphics
      case 'forward':
        titleText = isTh ? 'กราฟิกเต่า: เดินหน้า' : 'Turtle: Move Forward';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 108px; height: 36px;"><svg viewBox="0 0 108 36" width="108" height="36"><polygon points="2,2 94,2 106,18 94,34 2,34 14,18" fill="#d1fae5" stroke="#059669" stroke-width="1.6"/></svg><span class="fg-shape-label" style="color: #064e3b; font-size: 11px;">${isTh ? 'วิ่งไปข้างหน้า' : 'Forward'}</span></div>`;
        descText = isTh ? 'สั่งให้เต่าเคลื่อนที่ไปด้านหน้าตามระยะทางที่ระบุ' : 'Move the turtle forward by the given distance.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'ระยะทาง / จำนวนก้าว:' : 'Distance:'}</label>
            <input type="text" id="edit-turtle-dist" class="fg-form-input" value="${this.escapeHtml(node.data.expression || '100')}" autofocus required>
          </div>
        `;
        break;

      case 'turn':
        titleText = isTh ? 'กราฟิกเต่า: หมุนทิศทาง' : 'Turtle: Turn';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 104px; height: 40px;"><svg viewBox="0 0 104 40" width="104" height="40"><polygon points="2,20 22,2 22,9 82,9 82,2 102,20 82,38 82,31 22,31 22,38" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.6"/></svg><span class="fg-shape-label" style="color: #422006; font-size: 12px;">${isTh ? 'เปลี่ยน' : 'Turn'}</span></div>`;
        descText = isTh ? 'หมุนหัวเต่าไปทางซ้ายหรือขวาตามมุมองศาที่ต้องการ' : 'Turn the turtle left or right by the specified number of degrees.';
        formHtml = `
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
            <div class="fg-form-group">
              <label class="fg-form-label">${isTh ? 'ทิศทาง:' : 'Direction:'}</label>
              <select id="edit-turtle-dir" class="fg-form-select">
                <option value="right" ${node.data.direction !== 'left' ? 'selected' : ''}>${isTh ? 'ขวา' : 'Right'}</option>
                <option value="left" ${node.data.direction === 'left' ? 'selected' : ''}>${isTh ? 'ซ้าย' : 'Left'}</option>
              </select>
            </div>
            <div class="fg-form-group">
              <label class="fg-form-label">${isTh ? 'มุม (องศา):' : 'Angle (deg):'}</label>
              <input type="text" id="edit-turtle-angle" class="fg-form-input" value="${this.escapeHtml(node.data.expression || '90')}" required>
            </div>
          </div>
        `;
        break;

      case 'clear':
        titleText = isTh ? 'กราฟิกเต่า: ล้างภาพ' : 'Turtle: Clear Canvas';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 104px; height: 36px;"><svg viewBox="0 0 104 36" width="104" height="36"><polygon points="2,2 86,2 102,10 102,26 86,34 2,34" fill="#d1fae5" stroke="#059669" stroke-width="1.6"/><line x1="86" y1="2" x2="86" y2="34" stroke="#059669" stroke-width="1.5"/></svg><span class="fg-shape-label" style="color: #064e3b; padding-right: 12px; font-size: 12px;">${isTh ? 'ล้าง' : 'Clear'}</span></div>`;
        descText = isTh ? 'ลบเส้นที่วาดทั้งหมดบนพื้นที่กราฟิกเต่า' : 'Erase all drawings on the turtle canvas.';
        formHtml = `<p style="font-size: 13px; color: #475569;">${isTh ? 'คำสั่งนี้ทำงานทันทีโดยไม่ต้องตั้งค่าเพิ่มเติม' : 'This command requires no additional parameters.'}</p>`;
        break;

      case 'home':
        titleText = isTh ? 'กราฟิกเต่า: กลับจุดเริ่มต้น' : 'Turtle: Reset Position';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 104px; height: 38px;"><svg viewBox="0 0 104 38" width="104" height="38"><polygon points="52,2 102,12 102,36 2,36 2,12" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.6"/></svg><span class="fg-shape-label" style="color: #422006; padding-top: 5px; font-size: 12px;">${isTh ? 'บ้าน' : 'Home'}</span></div>`;
        descText = isTh ? 'ย้ายตำแหน่งเต่ากลับไปยังจุดกึ่งกลางเริ่มต้น' : 'Return the turtle to the origin point.';
        formHtml = `<p style="font-size: 13px; color: #475569;">${isTh ? 'คำสั่งนี้ทำงานทันทีโดยไม่ต้องตั้งค่าเพิ่มเติม' : 'This command requires no additional parameters.'}</p>`;
        break;

      case 'pen':
        titleText = isTh ? 'กราฟิกเต่า: สถานะปากกา' : 'Turtle: Pen Control';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 104px; height: 36px;"><svg viewBox="0 0 104 36" width="104" height="36"><polygon points="2,2 86,2 102,18 86,34 2,34" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.6"/><line x1="12" y1="2" x2="12" y2="34" stroke="#ca8a04" stroke-width="1.5"/><line x1="86" y1="2" x2="86" y2="34" stroke="#ca8a04" stroke-width="1.5"/></svg><span class="fg-shape-label" style="color: #422006; padding-right: 4px; font-size: 12px;">${isTh ? 'ปากกา' : 'Pen'}</span></div>`;
        descText = isTh ? 'เลือกว่าจะให้เต่าลากเส้นขณะเคลื่อนที่หรือไม่' : 'Control whether the turtle draws a line as it moves.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'สถานะปากกา:' : 'Pen State:'}</label>
            <select id="edit-turtle-penmode" class="fg-form-select">
              <option value="down" ${node.data.mode !== 'up' ? 'selected' : ''}>${isTh ? 'วางปากกา (วาดเส้น)' : 'Pen Down (Draw)'}</option>
              <option value="up" ${node.data.mode === 'up' ? 'selected' : ''}>${isTh ? 'ยกปากกา (ไม่วาดเส้น)' : 'Pen Up (Move only)'}</option>
            </select>
          </div>
        `;
        break;

      // File I/O
      case 'open':
        titleText = isTh ? 'จัดการไฟล์: เปิดไฟล์' : 'File: Open';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 102px; height: 36px;"><svg viewBox="0 0 102 36" width="102" height="36"><path d="M 15 2 L 100 2 Q 86 18 100 34 L 2 34 L 2 15 Z" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.6"/><path d="M 15 2 L 15 15 L 2 15" fill="none" stroke="#ca8a04" stroke-width="1.5"/></svg><span class="fg-shape-label" style="color: #422006; font-size: 12px;">${isTh ? 'เปิด' : 'Open'}</span></div>`;
        descText = isTh ? 'เชื่อมต่อกับไฟล์ข้อความเพื่อเตรียมอ่านหรือบันทึกข้อมูล' : 'Open a text file for reading or writing.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'ชื่อไฟล์:' : 'File Name:'}</label>
            <input type="text" id="edit-file-name" class="fg-form-input" value="${this.escapeHtml(node.data.filename || '"data.txt"')}" required>
          </div>
          <div class="fg-form-group" style="margin-top: 10px;">
            <label class="fg-form-label">${isTh ? 'โหมดการทำงาน:' : 'Access Mode:'}</label>
            <select id="edit-file-mode" class="fg-form-select">
              <option value="read" ${node.data.mode !== 'write' ? 'selected' : ''}>${isTh ? 'อ่านไฟล์' : 'Read'}</option>
              <option value="write" ${node.data.mode === 'write' ? 'selected' : ''}>${isTh ? 'เขียนทับไฟล์' : 'Write'}</option>
            </select>
          </div>
        `;
        break;

      case 'close':
        titleText = isTh ? 'จัดการไฟล์: ปิดไฟล์' : 'File: Close';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 102px; height: 36px;"><svg viewBox="0 0 102 36" width="102" height="36"><path d="M 16 2 L 87 2 L 100 15 L 100 34 L 16 34 Q 2 34 2 18 Q 2 2 16 2 Z" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.6"/><path d="M 87 2 L 87 15 L 100 15" fill="none" stroke="#ca8a04" stroke-width="1.5"/></svg><span class="fg-shape-label" style="color: #422006; font-size: 12px;">${isTh ? 'ปิด' : 'Close'}</span></div>`;
        descText = isTh ? 'ปิดการเชื่อมต่อไฟล์ที่เปิดใช้งานอยู่เมื่อทำงานเสร็จ' : 'Close the currently open file.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'ชื่อไฟล์:' : 'File Name:'}</label>
            <input type="text" id="edit-file-name" class="fg-form-input" value="${this.escapeHtml(node.data.filename || '"data.txt"')}" required>
          </div>
        `;
        break;

      case 'read':
        titleText = isTh ? 'จัดการไฟล์: อ่านข้อมูล' : 'File: Read Line';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 102px; height: 36px;"><svg viewBox="0 0 102 36" width="102" height="36"><path d="M 16 2 L 100 2 Q 86 18 100 34 L 16 34 Q 2 34 2 18 Q 2 2 16 2 Z" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.6"/></svg><span class="fg-shape-label" style="color: #0c4a6e; font-size: 12px;">${isTh ? 'อ่าน' : 'Read'}</span></div>`;
        descText = isTh ? 'ดึงข้อมูลหนึ่งบรรทัดจากไฟล์ที่เปิดอยู่มาเก็บลงในตัวแปร' : 'Read the next line from the open file into a variable.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'ตัวแปรรับข้อมูล:' : 'Target Variable:'}</label>
            <input type="text" id="edit-file-var" class="fg-form-input" value="${this.escapeHtml(node.data.variable || 'line')}" required>
          </div>
        `;
        break;

      case 'write':
        titleText = isTh ? 'จัดการไฟล์: เขียนข้อมูล' : 'File: Write Line';
        badgeHtml = `<div class="fg-svg-shape-btn" style="width: 102px; height: 36px;"><svg viewBox="0 0 102 36" width="102" height="36"><path d="M 16 2 L 100 2 Q 86 18 100 34 L 16 34 Q 2 34 2 18 Q 2 2 16 2 Z" fill="#d1fae5" stroke="#059669" stroke-width="1.6"/></svg><span class="fg-shape-label" style="color: #064e3b; font-size: 12px;">${isTh ? 'เขียน' : 'Write'}</span></div>`;
        descText = isTh ? 'บันทึกข้อความหรือค่านิพจน์ลงในไฟล์ที่เปิดไว้' : 'Write a value or text expression to the open file.';
        formHtml = `
          <div class="fg-form-group">
            <label class="fg-form-label">${isTh ? 'ข้อมูลหรือนิพจน์ที่จะเขียน:' : 'Expression to Write:'}</label>
            <input type="text" id="edit-file-expr" class="fg-form-input" value="${this.escapeHtml(node.data.expression || '"output line"')}" required>
          </div>
        `;
        break;
    }

    titleEl.textContent = titleText;
    badgeEl.innerHTML = badgeHtml;
    descEl.textContent = descText;
    bodyEl.innerHTML = formHtml;
    this.hideEditModalError();

    // Clear inline validation banner whenever the user edits any field
    bodyEl.querySelectorAll('input, textarea, select').forEach(field => {
      field.addEventListener('input', () => this.hideEditModalError());
      field.addEventListener('change', () => this.hideEditModalError());
    });

    // Localize buttons in dialog footer
    const saveBtn = document.getElementById('btn-save-node');
    if (saveBtn) saveBtn.textContent = isTh ? 'ตกลง' : 'OK';
    const cancelBtn = document.getElementById('btn-cancel-node');
    if (cancelBtn) cancelBtn.textContent = isTh ? 'ยกเลิก' : 'Cancel';
    const delBtn = document.getElementById('btn-delete-node');
    if (delBtn) delBtn.textContent = isTh ? 'ลบสัญลักษณ์' : 'Delete';
    const copyBtn = document.getElementById('btn-copy-node');
    if (copyBtn) copyBtn.textContent = isTh ? 'คัดลอก' : 'Copy';

    // Array checkbox toggle listener for Declare
    const isArrayCb = document.getElementById('edit-dec-isarray');
    if (isArrayCb) {
      isArrayCb.addEventListener('change', (e) => {
        const group = document.getElementById('edit-dec-arraysize-group');
        if (group) group.style.display = e.target.checked ? 'block' : 'none';
      });
    }

    // Attach quick key listeners
    bodyEl.querySelectorAll('.quick-key').forEach(qk => {
      qk.addEventListener('click', () => {
        const targetId = qk.getAttribute('data-target');
        const insertText = qk.getAttribute('data-val');
        const inputField = document.getElementById(targetId);
        if (inputField) {
          inputField.value += (inputField.value ? ' ' : '') + insertText;
          inputField.focus();
        }
      });
    });

    // Enter key saves form in single-line inputs
    bodyEl.querySelectorAll('input:not([type="checkbox"]):not([type="radio"])').forEach(input => {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.saveNodeEdit();
        }
      });
    });

    this.openModal('modal-edit-node');
  }

  // Custom confirmation dialog (replaces native browser confirm)
  showConfirmModal(message) {
    return new Promise((resolve) => {
      const modal = document.getElementById('modal-confirm');
      const msgEl = document.getElementById('confirm-modal-message');
      const btnOk = document.getElementById('btn-confirm-ok');
      const btnCancel = document.getElementById('btn-confirm-cancel');
      const btnClose = document.getElementById('btn-confirm-close');

      const isTh = i18n.currentLang === 'th';
      document.getElementById('confirm-modal-title').textContent = isTh ? 'ผังงาน' : 'Flowchart Simulator';
      btnOk.textContent = isTh ? 'ตกลง' : 'OK';
      btnCancel.textContent = isTh ? 'ยกเลิก' : 'Cancel';
      msgEl.textContent = message;

      modal.inert = false;
      modal.removeAttribute('aria-hidden');
      modal.classList.add('active');

      const cleanup = (result) => {
        modal.classList.remove('active');
        modal.inert = true;
        modal.setAttribute('aria-hidden', 'true');
        btnOk.removeEventListener('click', onOk);
        btnCancel.removeEventListener('click', onCancel);
        btnClose.removeEventListener('click', onCancel);
        resolve(result);
      };

      const onOk = () => cleanup(true);
      const onCancel = () => cleanup(false);

      btnOk.addEventListener('click', onOk);
      btnCancel.addEventListener('click', onCancel);
      btnClose.addEventListener('click', onCancel);
    });
  }

  // Render quick mathematical/logical keys toolbar
  renderQuickKeysBar(targetInputId, customKeys = null) {
    const defaultKeys = ['+', '-', '*', '/', '%', '&', '" "', '(', ')', 'sqrt()', 'random(10)'];
    const keys = customKeys || defaultKeys;

    return `
      <div class="quick-keys-bar" style="margin-top: 6px;">
        ${keys.map(k => `<button type="button" class="quick-key" data-target="${targetInputId}" data-val='${k}'>${k}</button>`).join('')}
      </div>
    `;
  }

  showEditModalError(message) {
    const errEl = document.getElementById('edit-modal-error');
    if (errEl) {
      errEl.textContent = `⚠ ${message}`;
      errEl.style.display = 'block';
    }
  }

  hideEditModalError() {
    const errEl = document.getElementById('edit-modal-error');
    if (errEl) {
      errEl.textContent = '';
      errEl.style.display = 'none';
    }
  }

  // Save changes from Edit Node Modal (with strict CS & syntax validation)
  saveNodeEdit() {
    if (!this.editingNodeId) return;
    const found = this.model.findNode(this.editingNodeId);
    if (!found) return;

    const node = found.node;
    const isTh = i18n.currentLang === 'th';
    const newData = {};

    const fail = (msg, focusId = null) => {
      this.showEditModalError(msg);
      if (focusId) {
        const el = document.getElementById(focusId);
        if (el) el.focus();
      }
      return;
    };

    switch (node.type) {
      case 'declare': {
        const nameEl = document.getElementById('edit-dec-name');
        const rawName = nameEl ? nameEl.value.trim() : '';
        const decCheck = validateDeclareNames(rawName);
        if (!decCheck.valid) return fail(decCheck.error, 'edit-dec-name');
        newData.name = decCheck.names.join(', ');

        const typeEl = document.querySelector('input[name="fg-var-type"]:checked');
        newData.varType = typeEl ? typeEl.value : 'Integer';
        const isArrayEl = document.getElementById('edit-dec-isarray');
        newData.isArray = isArrayEl ? isArrayEl.checked : false;
        if (newData.isArray) {
          const sizeEl = document.getElementById('edit-dec-arraysize');
          const sizeStr = sizeEl ? sizeEl.value.trim() : '';
          const sizeSyntax = Evaluator.validateSyntax(sizeStr);
          if (!sizeSyntax.valid) return fail(sizeSyntax.error, 'edit-dec-arraysize');
          newData.arraySize = sizeStr;
        }
        break;
      }

      case 'assign': {
        const varEl = document.getElementById('edit-assign-var');
        const exprEl = document.getElementById('edit-assign-expr');
        const rawVar = varEl ? varEl.value.trim() : '';
        const rawExpr = exprEl ? exprEl.value.trim() : '';

        const targetCheck = validateTargetVariable(rawVar, true);
        if (!targetCheck.valid) return fail(targetCheck.error, 'edit-assign-var');
        if (targetCheck.isArray) {
          const idxSyntax = Evaluator.validateSyntax(targetCheck.indexExpr);
          if (!idxSyntax.valid) return fail(idxSyntax.error, 'edit-assign-var');
        }
        if (!rawExpr) {
          return fail(isTh ? 'กรุณาระบุสูตรหรือนิพจน์ทางด้านขวา' : 'Please enter an expression to assign.', 'edit-assign-expr');
        }
        const exprSyntax = Evaluator.validateSyntax(rawExpr);
        if (!exprSyntax.valid) return fail(exprSyntax.error, 'edit-assign-expr');

        newData.variable = rawVar;
        newData.expression = rawExpr;
        break;
      }

      case 'input': {
        const varEl = document.getElementById('edit-input-var');
        const promptEl = document.getElementById('edit-input-prompt');
        const rawVar = varEl ? varEl.value.trim() : '';

        const targetCheck = validateTargetVariable(rawVar, true);
        if (!targetCheck.valid) return fail(targetCheck.error, 'edit-input-var');
        if (targetCheck.isArray) {
          const idxSyntax = Evaluator.validateSyntax(targetCheck.indexExpr);
          if (!idxSyntax.valid) return fail(idxSyntax.error, 'edit-input-var');
        }

        newData.variable = rawVar;
        newData.prompt = promptEl ? promptEl.value.trim() : '';
        break;
      }

      case 'output': {
        const exprEl = document.getElementById('edit-output-expr');
        const newlineEl = document.getElementById('edit-output-newline');
        const rawExpr = exprEl ? exprEl.value.trim() : '';

        if (!rawExpr) {
          return fail(
            isTh ? 'กรุณาระบุข้อความ (ใส่ "..." ครอบ) ตัวแปร หรือนิพจน์ที่ต้องการแสดงผล' : 'Please enter a quoted string ("..."), variable, or expression to display.',
            'edit-output-expr'
          );
        }
        const exprSyntax = Evaluator.validateSyntax(rawExpr);
        if (!exprSyntax.valid) return fail(exprSyntax.error, 'edit-output-expr');

        newData.expression = rawExpr;
        newData.newline = newlineEl ? newlineEl.checked : true;
        break;
      }

      case 'if': {
        const condEl = document.getElementById('edit-if-cond');
        const rawCond = condEl ? condEl.value.trim() : '';
        if (!rawCond) return fail(isTh ? 'กรุณาระบุเงื่อนไขการเปรียบเทียบ เช่น x >= 50' : 'Please enter a condition (e.g. x >= 50).', 'edit-if-cond');
        const condSyntax = Evaluator.validateSyntax(rawCond);
        if (!condSyntax.valid) return fail(condSyntax.error, 'edit-if-cond');
        newData.condition = rawCond;
        break;
      }

      case 'while': {
        const condEl = document.getElementById('edit-while-cond');
        const rawCond = condEl ? condEl.value.trim() : '';
        if (!rawCond) return fail(isTh ? 'กรุณาระบุเงื่อนไขการวนซ้ำ เช่น i <= 10' : 'Please enter a loop condition.', 'edit-while-cond');
        const condSyntax = Evaluator.validateSyntax(rawCond);
        if (!condSyntax.valid) return fail(condSyntax.error, 'edit-while-cond');
        newData.condition = rawCond;
        break;
      }

      case 'for': {
        const varEl = document.getElementById('edit-for-var');
        const startEl = document.getElementById('edit-for-start');
        const endEl = document.getElementById('edit-for-end');
        const dirEl = document.getElementById('edit-for-dir');
        const stepEl = document.getElementById('edit-for-step');

        const varCheck = validateIdentifier(varEl ? varEl.value.trim() : '');
        if (!varCheck.valid) return fail(varCheck.error, 'edit-for-var');

        const startStr = startEl ? startEl.value.trim() : '';
        const endStr = endEl ? endEl.value.trim() : '';
        const stepStr = stepEl ? stepEl.value.trim() : '1';

        const sCheck = Evaluator.validateSyntax(startStr);
        if (!sCheck.valid) return fail(sCheck.error, 'edit-for-start');
        const eCheck = Evaluator.validateSyntax(endStr);
        if (!eCheck.valid) return fail(eCheck.error, 'edit-for-end');
        const stCheck = Evaluator.validateSyntax(stepStr);
        if (!stCheck.valid) return fail(stCheck.error, 'edit-for-step');

        newData.variable = varCheck.name;
        newData.start = startStr;
        newData.end = endStr;
        newData.direction = dirEl ? dirEl.value : 'inc';
        newData.step = stepStr;
        break;
      }

      case 'do': {
        const condEl = document.getElementById('edit-do-cond');
        const rawCond = condEl ? condEl.value.trim() : '';
        if (!rawCond) return fail(isTh ? 'กรุณาระบุเงื่อนไขการวนซ้ำ' : 'Please enter a loop condition.', 'edit-do-cond');
        const condSyntax = Evaluator.validateSyntax(rawCond);
        if (!condSyntax.valid) return fail(condSyntax.error, 'edit-do-cond');
        newData.condition = rawCond;
        break;
      }

      case 'call': {
        const exprEl = document.getElementById('edit-call-expr');
        const rawCall = exprEl ? exprEl.value.trim() : '';
        const parsed = Simulator.parseCallExpression(rawCall);
        if (!parsed.valid) return fail(parsed.error, 'edit-call-expr');
        for (const argExpr of parsed.argExprs) {
          const syn = Evaluator.validateSyntax(argExpr);
          if (!syn.valid) return fail(syn.error, 'edit-call-expr');
        }
        newData.expression = rawCall;
        break;
      }

      case 'comment': {
        const textEl = document.getElementById('edit-comment-text');
        newData.text = textEl ? textEl.value.trim() : '';
        break;
      }

      // Turtle Graphics
      case 'forward': {
        const distEl = document.getElementById('edit-turtle-dist');
        const distStr = distEl ? distEl.value.trim() : '';
        const dCheck = Evaluator.validateSyntax(distStr);
        if (!dCheck.valid) return fail(dCheck.error, 'edit-turtle-dist');
        newData.expression = distStr;
        break;
      }

      case 'turn': {
        const dirEl = document.getElementById('edit-turtle-dir');
        const angleEl = document.getElementById('edit-turtle-angle');
        const angleStr = angleEl ? angleEl.value.trim() : '';
        const aCheck = Evaluator.validateSyntax(angleStr);
        if (!aCheck.valid) return fail(aCheck.error, 'edit-turtle-angle');
        newData.direction = dirEl ? dirEl.value : 'right';
        newData.expression = angleStr;
        break;
      }

      case 'pen': {
        const penEl = document.getElementById('edit-turtle-penmode');
        newData.mode = penEl ? penEl.value : 'down';
        break;
      }

      // File I/O
      case 'open': {
        const fileEl = document.getElementById('edit-file-name');
        const modeEl = document.getElementById('edit-file-mode');
        const fileStr = fileEl ? fileEl.value.trim() : '';
        const fCheck = Evaluator.validateSyntax(fileStr);
        if (!fCheck.valid) return fail(fCheck.error, 'edit-file-name');
        newData.filename = fileStr;
        newData.mode = modeEl ? modeEl.value : 'read';
        break;
      }

      case 'close': {
        const fileEl = document.getElementById('edit-file-name');
        const fileStr = fileEl ? fileEl.value.trim() : '';
        const fCheck = Evaluator.validateSyntax(fileStr);
        if (!fCheck.valid) return fail(fCheck.error, 'edit-file-name');
        newData.filename = fileStr;
        break;
      }

      case 'read': {
        const varEl = document.getElementById('edit-file-var');
        const rawVar = varEl ? varEl.value.trim() : '';
        const targetCheck = validateTargetVariable(rawVar, true);
        if (!targetCheck.valid) return fail(targetCheck.error, 'edit-file-var');
        newData.variable = rawVar;
        break;
      }

      case 'write': {
        const exprEl = document.getElementById('edit-file-expr');
        const exprStr = exprEl ? exprEl.value.trim() : '';
        const wCheck = Evaluator.validateSyntax(exprStr);
        if (!wCheck.valid) return fail(wCheck.error, 'edit-file-expr');
        newData.expression = exprStr;
        break;
      }
    }

    this.hideEditModalError();
    this.model.updateNode(this.editingNodeId, newData);
    this.closeAllModals();
    this.showToast(i18n.t('toastSaved'));
  }

  // --- PRESET EXAMPLES ---
  setupPresets() {
    const container = document.getElementById('preset-list-container');
    if (!container) return;

    container.innerHTML = examples.map(ex => `
      <div class="preset-card" data-preset-id="${ex.id}">
        <div class="preset-title">${i18n.currentLang === 'th' ? ex.titleTh : ex.titleEn}</div>
        <div class="preset-desc">${i18n.currentLang === 'th' ? ex.descTh : ex.descEn}</div>
      </div>
    `).join('');

    container.querySelectorAll('.preset-card').forEach(card => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-preset-id');
        const found = examples.find(e => e.id === id);
        if (found) {
          this.simulator.reset();
          this.resetPendingInput();
          this.model.loadJSON(getLocalizedProgram(found, i18n.currentLang), true);
          this.clearConsole();
          this.closeAllModals();
          this.renderer.fitToScreen();
          const presetName = i18n.currentLang === 'th' ? found.titleTh : found.titleEn;
          this.showToast(i18n.t('toastPresetLoaded').replace('{name}', presetName));
        }
      });
    });
  }

  // --- TERMINAL I/O & WATCH TABLE ---
  appendConsoleOutput(text, newline = true) {
    const consoleOutput = document.getElementById('console-output');
    if (!consoleOutput) return;

    if (this._pendingInlineOutEl && consoleOutput.contains(this._pendingInlineOutEl)) {
      this._pendingInlineOutEl.textContent += text;
    } else {
      const line = document.createElement('div');
      line.className = 'console-line console-line-out';
      line.textContent = text;
      consoleOutput.appendChild(line);
      this._pendingInlineOutEl = line;
    }

    if (newline) {
      this._pendingInlineOutEl = null;
    }
    this.trimConsoleLines(consoleOutput);
    consoleOutput.scrollTop = consoleOutput.scrollHeight;
  }

  appendConsoleOutputsBatch(chunks) {
    if (!chunks || chunks.length === 0) return;
    const consoleOutput = document.getElementById('console-output');
    if (!consoleOutput) return;

    const maxLines = this.MAX_CONSOLE_LINES || 2000;
    let items = chunks;
    let truncatedInBatch = false;
    if (items.length > maxLines) {
      items = items.slice(items.length - maxLines);
      this._pendingInlineOutEl = null;
      truncatedInBatch = true;
    }

    const frag = document.createDocumentFragment();
    let inlineEl = (this._pendingInlineOutEl && consoleOutput.contains(this._pendingInlineOutEl))
      ? this._pendingInlineOutEl
      : null;

    for (let i = 0; i < items.length; i++) {
      const { text, newline } = items[i];
      if (inlineEl) {
        inlineEl.textContent += text;
      } else {
        const line = document.createElement('div');
        line.className = 'console-line console-line-out';
        line.textContent = text;
        frag.appendChild(line);
        inlineEl = line;
      }
      if (newline !== false) {
        inlineEl = null;
      }
    }

    this._pendingInlineOutEl = inlineEl;
    consoleOutput.appendChild(frag);
    this.trimConsoleLines(consoleOutput, truncatedInBatch);
    consoleOutput.scrollTop = consoleOutput.scrollHeight;
  }

  trimConsoleLines(consoleOutput, forceNotice = false) {
    const maxLines = this.MAX_CONSOLE_LINES || 2000;
    let trimmed = forceNotice;
    const excess = consoleOutput.childElementCount - maxLines;
    if (excess > 0) {
      trimmed = true;
      for (let i = 0; i < excess; i++) {
        const first = consoleOutput.firstElementChild;
        if (!first) break;
        if (first === this._pendingInlineOutEl) this._pendingInlineOutEl = null;
        first.remove();
      }
    }
    if (trimmed) {
      const first = consoleOutput.firstElementChild;
      if (!first || !first.hasAttribute('data-console-truncated')) {
        const notice = document.createElement('div');
        notice.className = 'console-line console-line-system';
        notice.setAttribute('data-console-truncated', '1');
        notice.textContent = i18n.currentLang === 'th'
          ? `… (แสดงเฉพาะ ${maxLines.toLocaleString()} บรรทัดล่าสุด)`
          : `… (showing latest ${maxLines.toLocaleString()} lines)`;
        consoleOutput.insertBefore(notice, consoleOutput.firstChild);
      }
    }
  }

  appendConsoleLine(text, cssClass = 'console-line-out') {
    const consoleOutput = document.getElementById('console-output');
    if (!consoleOutput) return;

    // Close any open inline output line before appending system/input/error lines
    this._pendingInlineOutEl = null;

    const line = document.createElement('div');
    line.className = `console-line ${cssClass}`;
    line.textContent = text;
    consoleOutput.appendChild(line);
    this.trimConsoleLines(consoleOutput);
    consoleOutput.scrollTop = consoleOutput.scrollHeight;
  }

  clearConsole() {
    this._pendingInlineOutEl = null;
    const consoleOutput = document.getElementById('console-output');
    if (consoleOutput) {
      consoleOutput.innerHTML = `<div class="console-line console-line-system">${this.escapeHtml(i18n.t('consoleWelcome'))}</div>`;
    }
  }

  resetPendingInput() {
    this.currentInputResolver = null;
    this.pendingInputVar = null;
    this.pendingInputPrompt = null;
    this.pendingInputType = null;
    const inputField = document.getElementById('console-input-field');
    if (inputField) {
      inputField.value = '';
      inputField.placeholder = i18n.t('consolePlaceholder');
    }
  }

  activateConsoleInput(varName, promptText, callback, varType = null) {
    this.currentInputResolver = callback;
    this.pendingInputVar = varName;
    this.pendingInputPrompt = promptText;
    this.pendingInputType = varType;
    this.refreshConsoleInputPrompt();
    const inputField = document.getElementById('console-input-field');
    if (inputField) inputField.focus();
    // Switch to console view on mobile so user can type immediately
    this.ensureConsoleVisibleOnMobile();
  }

  refreshConsoleInputPrompt() {
    if (!this.pendingInputVar) return;
    const varName = this.pendingInputVar;
    const inputField = document.getElementById('console-input-field');
    const statusBar = document.getElementById('console-status-bar');
    const baseName = varName.split('[')[0];
    const existingVar = this.simulator.getVariable(baseName);
    const varType = this.pendingInputType || (existingVar ? existingVar.type : 'Integer');
    const localizedType = i18n.typeLabel(varType);
    const isTh = i18n.currentLang === 'th';

    if (statusBar) {
      statusBar.textContent = isTh
        ? `กรุณาป้อนค่าชนิด ${localizedType} สำหรับตัวแปร ${varName}`
        : `Please enter a value of type ${localizedType} for ${varName}`;
    }
    if (inputField) {
      let prompt = translatePresetString(this.pendingInputPrompt || '', i18n.currentLang);
      // Avoid showing a Thai prompt in EN mode or an English default prompt in TH mode
      if (!prompt || (!isTh && /[\u0E00-\u0E7F]/.test(prompt)) || (isTh && /^Please enter value for /i.test(prompt))) {
        prompt = isTh
          ? `ป้อนค่าสำหรับ ${varName} (${localizedType}):`
          : `Enter value for ${varName} (${localizedType}):`;
      }
      inputField.placeholder = prompt;
    }
  }

  updateWatchTable() {
    const tbody = document.getElementById('watch-tbody');
    const emptyState = document.getElementById('watch-empty');
    if (!tbody) return;

    const vars = this.simulator.variables;
    const keys = Object.keys(vars);

    if (keys.length === 0) {
      tbody.innerHTML = '';
      if (emptyState) emptyState.style.display = 'flex';
      return;
    }

    if (emptyState) emptyState.style.display = 'none';

    let html = '';
    for (const key of keys) {
      const v = vars[key];
      let displayVal = i18n.t('unassigned');

      if (v.isArray) {
        displayVal = `[${v.arrayData.map(item => typeof item === 'boolean' ? (item ? i18n.t('boolTrue') : i18n.t('boolFalse')) : item).join(', ')}]`;
      } else if (v.value !== undefined) {
        if (typeof v.value === 'boolean') {
          displayVal = v.value ? i18n.t('boolTrue') : i18n.t('boolFalse');
        } else {
          displayVal = typeof v.value === 'string' ? `"${v.value}"` : String(v.value);
        }
      }

      const typeLabel = i18n.typeLabel(v.type);
      html += `
        <tr>
          <td><strong>${this.escapeHtml(v.name)}</strong></td>
          <td><span class="var-type-badge badge-${v.type}">${this.escapeHtml(typeLabel)}${v.isArray ? '[]' : ''}</span></td>
          <td class="var-val-cell">${this.escapeHtml(displayVal)}</td>
        </tr>
      `;
    }

    tbody.innerHTML = html;
  }

  updateCodeView() {
    const codeDisplay = document.getElementById('code-display');
    if (!codeDisplay) return;
    const lines = CodeGenerator.generateLines(this.model.program, this.currentCodeLang);
    codeDisplay.innerHTML = lines.map((line, idx) => {
      const match = line.text.match(/^(\s*)(.*)$/);
      const indent = match ? match[1] : '';
      const body = match ? match[2] : line.text;
      const bodyHtml = line.kind && body
        ? `<span class="fg-code-pill fg-code-kind-${line.kind}">${this.escapeHtml(body)}</span>`
        : this.escapeHtml(body);
      const nodeAttr = line.nodeId ? ` data-node-id="${this.escapeHtml(line.nodeId)}"` : '';
      return `<div class="fg-code-row"${nodeAttr}><span class="fg-code-gutter">${idx + 1}</span><span class="fg-code-content"><span class="fg-code-indent">${indent}</span>${bodyHtml}</span></div>`;
    }).join('');
    if (this.simulator.currentNodeId) {
      this.highlightCodeLine(this.simulator.currentNodeId);
    }
  }

  highlightCodeLine(nodeId) {
    const codeDisplay = document.getElementById('code-display');
    if (!codeDisplay) return;
    codeDisplay.querySelectorAll('.fg-code-row-active').forEach(el => el.classList.remove('fg-code-row-active'));
    if (!nodeId) return;
    const safeId = (typeof CSS !== 'undefined' && typeof CSS.escape === 'function')
      ? CSS.escape(String(nodeId))
      : String(nodeId).replace(/([!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, '\\$1');
    const rows = codeDisplay.querySelectorAll(`.fg-code-row[data-node-id="${safeId}"]`);
    rows.forEach((row, idx) => {
      row.classList.add('fg-code-row-active');
      if (idx === 0) {
        row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
  }

  // --- FUNCTION / SUBROUTINE BAR ---
  renderFunctionBar() {
    const tabsEl = document.getElementById('function-tabs');
    if (!tabsEl) return;
    const isTh = i18n.currentLang === 'th';
    const activeId = this.model.activeFunctionId || 'main';
    const fns = this.model.getFunctions();

    let html = `<button type="button" class="fn-tab ${activeId === 'main' ? 'active' : ''}" data-fn-id="main">${this.escapeHtml(i18n.t('mainTab'))}</button>`;
    for (const fn of fns) {
      const pStr = (fn.params || []).map(p => p.name).join(', ');
      html += `
        <button type="button" class="fn-tab ${activeId === fn.id ? 'active' : ''}" data-fn-id="${this.escapeHtml(fn.id)}">
          <span>${this.escapeHtml(fn.name)}(${this.escapeHtml(pStr)})</span>
          <span class="fn-tab-del" data-del-fn="${this.escapeHtml(fn.id)}" title="${isTh ? 'ลบฟังก์ชัน' : 'Delete function'}">&times;</span>
        </button>
      `;
    }
    tabsEl.innerHTML = html;

    tabsEl.querySelectorAll('.fn-tab').forEach(tab => {
      tab.addEventListener('click', async (e) => {
        const delBtn = e.target.closest('.fn-tab-del');
        if (delBtn) {
          e.stopPropagation();
          const delId = delBtn.getAttribute('data-del-fn');
          const foundFn = fns.find(f => f.id === delId);
          if (foundFn) {
            const msg = isTh
              ? `คุณต้องการลบฟังก์ชัน "${foundFn.name}()" หรือไม่?`
              : `Delete function "${foundFn.name}()"?`;
            const ok = await this.showConfirmModal(msg);
            if (ok) {
              this.model.deleteFunction(delId);
              this.renderer.fitToScreen();
              this.showToast(i18n.t('fnDeleted').replace('{name}', foundFn.name));
            }
          }
          return;
        }
        const fnId = tab.getAttribute('data-fn-id');
        this.model.setActiveFunction(fnId);
        this.renderer.fitToScreen();
      });
    });
  }

  openNewFunctionModal() {
    const isTh = i18n.currentLang === 'th';
    const nameInput = document.getElementById('new-fn-name');
    const paramsInput = document.getElementById('new-fn-params');
    const errEl = document.getElementById('new-fn-modal-error');
    const nameLbl = document.getElementById('new-fn-name-label');
    const paramsLbl = document.getElementById('new-fn-params-label');
    const paramsHint = document.getElementById('new-fn-params-hint');

    if (nameLbl) nameLbl.textContent = isTh ? 'ชื่อฟังก์ชัน (ภาษาอังกฤษเท่านั้น):' : 'Function Name (English identifier):';
    if (paramsLbl) paramsLbl.textContent = isTh ? 'พารามิเตอร์ (ไม่บังคับ, รูปแบบ: ชื่อ:ชนิด คั่นด้วย ,):' : 'Parameters (optional, e.g. n: Integer, msg: String):';
    if (paramsHint) paramsHint.textContent = isTh ? 'ชนิดที่รองรับ: Integer, Real, String, Boolean (ปล่อยว่างได้หากไม่มีพารามิเตอร์)' : 'Supported types: Integer, Real, String, Boolean (leave blank if none).';
    if (nameInput) nameInput.value = '';
    if (paramsInput) paramsInput.value = '';
    if (errEl) { errEl.textContent = ''; errEl.style.display = 'none'; }

    this.openModal('modal-new-function');
    if (nameInput) setTimeout(() => nameInput.focus(), 50);
  }

  createNewFunction() {
    const isTh = i18n.currentLang === 'th';
    const nameInput = document.getElementById('new-fn-name');
    const paramsInput = document.getElementById('new-fn-params');
    const errEl = document.getElementById('new-fn-modal-error');

    const showErr = (msg) => {
      if (errEl) { errEl.textContent = `⚠ ${msg}`; errEl.style.display = 'block'; }
    };

    const nameCheck = validateIdentifier(nameInput ? nameInput.value.trim() : '');
    if (!nameCheck.valid) {
      const fnErr = nameCheck.error
        .replace(/ชื่อตัวแปร/g, 'ชื่อฟังก์ชัน')
        .replace(/Variable name/g, 'Function name')
        .replace(/variable name/g, 'function name');
      return showErr(fnErr);
    }

    if (this.model.findFunctionByName(nameCheck.name)) {
      return showErr(isTh ? `มีฟังก์ชันชื่อ '${nameCheck.name}' อยู่แล้ว` : `Function '${nameCheck.name}' already exists.`);
    }

    const params = [];
    const seenParams = new Set();
    const rawParams = paramsInput ? paramsInput.value.trim() : '';
    const validTypes = { integer: 'Integer', int: 'Integer', real: 'Real', float: 'Real', double: 'Real', string: 'String', str: 'String', boolean: 'Boolean', bool: 'Boolean' };

    if (rawParams) {
      for (const part of rawParams.split(',')) {
        const clean = part.trim();
        if (!clean) return showErr(isTh ? 'พบเครื่องหมายจุลภาคเกินในพารามิเตอร์' : 'Empty parameter entry.');
        const pieces = clean.split(':').map(s => s.trim());
        const pName = pieces[0];
        const pTypeRaw = (pieces[1] || 'Integer').toLowerCase();
        const idCheck = validateIdentifier(pName);
        if (!idCheck.valid) return showErr(idCheck.error);
        if (seenParams.has(idCheck.name.toLowerCase())) {
          return showErr(isTh ? `ชื่อพารามิเตอร์ '${idCheck.name}' ซ้ำกัน` : `Duplicate parameter '${idCheck.name}'.`);
        }
        const mappedType = validTypes[pTypeRaw];
        if (!mappedType) {
          return showErr(isTh ? `ชนิดพารามิเตอร์ '${pieces[1]}' ไม่ถูกต้อง (ใช้ Integer, Real, String หรือ Boolean)` : `Invalid parameter type '${pieces[1]}'.`);
        }
        seenParams.add(idCheck.name.toLowerCase());
        params.push({ name: idCheck.name, varType: mappedType });
      }
    }

    const fn = this.model.addFunction(nameCheck.name, params);
    this.closeAllModals();
    this.renderer.fitToScreen();
    this.showToast(i18n.t('fnCreated').replace('{name}', fn.name));
  }

  // --- VIRTUAL FILES UI ---
  renderVirtualFiles(files) {
    const container = document.getElementById('virtual-files-list');
    if (!container) return;
    if (!files || files.length === 0) {
      container.innerHTML = `<div class="virtual-files-empty">${this.escapeHtml(i18n.t('noVirtualFiles'))}</div>`;
      return;
    }
    const isTh = i18n.currentLang === 'th';
    container.innerHTML = files.map(f => {
      const statusBadge = f.isOpen
        ? `<span class="vf-badge vf-badge-open">${f.mode === 'write' ? (isTh ? 'เปิดเขียน' : 'WRITE') : (isTh ? 'เปิดอ่าน' : 'READ')}</span>`
        : `<span class="vf-badge vf-badge-closed">${isTh ? 'ปิดแล้ว' : 'CLOSED'}</span>`;
      const content = f.lines.length > 0 ? this.escapeHtml(f.lines.join('\n')) : `<em style="opacity:0.6;">(${isTh ? 'ไฟล์ว่าง' : 'empty'})</em>`;
      return `
        <div class="vf-file-card">
          <div class="vf-file-head">
            <span class="vf-file-name">📄 ${this.escapeHtml(f.name)}</span>
            ${statusBadge}
          </div>
          <pre class="vf-file-content">${content}</pre>
        </div>
      `;
    }).join('');
  }

  // --- TABS & RESPONSIVE VIEWPORTS ---
  switchSidebarTab(tabName) {
    document.querySelectorAll('.sidebar-tab').forEach(t => {
      t.classList.toggle('active', t.getAttribute('data-tab') === tabName);
    });

    document.querySelectorAll('.panel-content').forEach(p => {
      p.classList.remove('active');
    });

    const activePanel = document.getElementById(`tab-panel-${tabName}`);
    if (activePanel) activePanel.classList.add('active');

    if (tabName === 'code') {
      this.updateCodeView();
    }
  }

  switchMobileView(viewName) {
    document.querySelectorAll('.mobile-nav-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-mobile-view') === viewName);
    });

    const sidebar = document.getElementById('sidebar');

    if (viewName === 'canvas') {
      sidebar.classList.remove('mobile-open');
    } else {
      sidebar.classList.add('mobile-open');
      this.switchSidebarTab(viewName);
    }
  }

  ensureConsoleVisibleOnMobile() {
    const consolePanel = document.getElementById('tab-panel-console');
    const isConsoleActive = consolePanel && consolePanel.classList.contains('active');
    if (window.innerWidth <= 768) {
      const sidebar = document.getElementById('sidebar');
      if (sidebar && sidebar.classList.contains('mobile-open') && isConsoleActive) return;
      this.switchMobileView('console');
    } else {
      if (isConsoleActive) return;
      this.switchSidebarTab('console');
    }
  }

  // --- LOCALIZATION & THEME ---
  setupLanguage() {
    const btnLang = document.getElementById('btn-lang');
    const langIndicator = document.getElementById('lang-indicator');

    btnLang.addEventListener('click', () => {
      const nextLang = i18n.currentLang === 'th' ? 'en' : 'th';
      i18n.setLang(nextLang);
      langIndicator.textContent = nextLang.toUpperCase();
      localizeProgramInPlace(this.model.program, nextLang); // Translate built-in preset labels/prompts on canvas
      this.renderFunctionBar();   // Refresh Main/หลัก tab & delete tooltips immediately
      this.renderer.render();     // Re-render canvas shapes, types & branch labels immediately
      this.updateWatchTable();    // Refresh variable type badges & values immediately
      this.setupPresets();        // Refresh preset names in modal
      this.updateCodeView();      // Refresh code generator view
      const statusBar = document.getElementById('console-status-bar');
      if (this.simulator.status === 'waiting_input' && this.pendingInputVar) {
        this.refreshConsoleInputPrompt();
      } else if (statusBar && this.simulator.status === 'idle') {
        statusBar.textContent = i18n.t('readyStatus');
      } else if (statusBar && this.simulator.status === 'finished') {
        statusBar.textContent = i18n.t('finishedStatus');
      } else if (statusBar && this.simulator.status === 'running') {
        statusBar.textContent = i18n.t('runningStatus');
      }
      const consoleOutput = document.getElementById('console-output');
      if (consoleOutput && consoleOutput.children.length === 1 && consoleOutput.firstElementChild.classList.contains('console-line-system')) {
        consoleOutput.firstElementChild.textContent = i18n.t('consoleWelcome');
      }
      this.showToast(i18n.t('toastLangSwitched'));
    });

    i18n.updateDOM();
  }

  setupTheme() {
    const btnTheme = document.getElementById('btn-theme');
    const iconDark = document.getElementById('theme-icon-dark');
    const iconLight = document.getElementById('theme-icon-light');

    const syncIcons = (theme) => {
      if (theme === 'light') {
        iconDark.style.display = 'none';
        iconLight.style.display = 'block';
      } else {
        iconDark.style.display = 'block';
        iconLight.style.display = 'none';
      }
    };

    let savedTheme = null;
    try {
      savedTheme = localStorage.getItem('flowchart_sim_theme') || localStorage.getItem('theme');
    } catch (e) {
      console.warn('Could not read theme from localStorage', e);
    }
    const initialTheme = (savedTheme === 'dark' || savedTheme === 'light')
      ? savedTheme
      : (document.documentElement.getAttribute('data-theme') || 'light');
    document.documentElement.setAttribute('data-theme', initialTheme);
    syncIcons(initialTheme);

    btnTheme.addEventListener('click', () => {
      const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
      const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', nextTheme);
      syncIcons(nextTheme);
      try {
        localStorage.setItem('flowchart_sim_theme', nextTheme);
      } catch (e) {
        console.warn('Could not save theme to localStorage', e);
      }
    });
  }

  // Toast Notification (Normal: bottom-right, Error: professional centered dialog)
  showToast(message, isError = false) {
    if (isError) {
      this.showErrorModal(message);
      return;
    }

    const toast = document.getElementById('toast');
    const toastText = document.getElementById('toast-text');
    if (!toast) return;

    toastText.textContent = message;
    toast.classList.add('show');

    clearTimeout(this._toastTimeout);
    this._toastTimeout = setTimeout(() => {
      toast.classList.remove('show');
    }, 2200);
  }

  // Professional Centered Error Dialog
  showErrorModal(rawMessage) {
    const modal = document.getElementById('modal-error');
    const titleEl = document.getElementById('error-modal-title');
    const msgEl = document.getElementById('error-modal-message');
    const hintEl = document.getElementById('error-modal-hint');
    const okBtn = document.getElementById('btn-error-ok');
    if (!modal) return;

    const isTh = i18n.currentLang === 'th';
    const cleanMsg = String(rawMessage || '').replace(/^(ข้อผิดพลาด|Error)\s*:\s*/i, '').trim();

    if (titleEl) {
      titleEl.textContent = isTh ? 'พบข้อผิดพลาดในการทำงาน' : 'Runtime Error';
    }
    if (msgEl) {
      msgEl.textContent = cleanMsg || (isTh ? 'ไม่สามารถดำเนินการต่อได้' : 'An unexpected error occurred.');
    }
    if (okBtn) {
      okBtn.textContent = isTh ? 'ตกลง' : 'OK';
    }

    // Contextual helpful guidance (supports both Thai and English error messages)
    if (hintEl) {
      let hint = '';
      if (/ภาษาไทย|non-english|non-ascii/i.test(cleanMsg)) {
        hint = isTh
          ? 'คำแนะนำ: ชื่อตัวแปรต้องใช้ภาษาอังกฤษ (A-Z, a-z, 0-9, _) เท่านั้น ส่วนข้อความภาษาไทยต้องใส่เครื่องหมายคำพูดคู่ "..." ครอบเสมอ'
          : 'Tip: Variable names must use English letters/digits/underscore only. Enclose text strings in double quotes ("...").';
      } else if (/คำสงวน|reserved keyword/i.test(cleanMsg)) {
        hint = isTh
          ? 'คำแนะนำ: เปลี่ยนชื่อตัวแปรไม่ให้ตรงกับคำสั่งหรือคำสงวนมาตรฐาน เช่น count, score, total'
          : 'Tip: Choose a different variable name that does not conflict with reserved words (e.g. count, score, total).';
      } else if (/เครื่องหมาย '&'|concatenate/i.test(cleanMsg)) {
        hint = isTh
          ? 'คำแนะนำ: ใช้เครื่องหมาย + สำหรับบวกตัวเลข และใช้เครื่องหมาย & สำหรับต่อข้อความ เช่น "ผลรวม = " & sum'
          : 'Tip: Use + for numeric addition and & for string concatenation (e.g. "Total = " & sum).';
      } else if (/ชนิดข้อมูลไม่ตรงกัน|type mismatch|ไม่ใช่จำนวนเต็ม|ไม่ใช่จำนวนจริง|ไม่ใช่บูลีน|invalid integer|invalid real|invalid boolean/i.test(cleanMsg)) {
        hint = isTh
          ? 'คำแนะนำ: ตรวจสอบชนิดข้อมูลของตัวแปร (จำนวนเต็ม / จำนวนจริง / ข้อความ / บูลีน) ให้ตรงกับค่าที่ป้อนหรือกำหนด'
          : 'Tip: Ensure the value matches the declared data type (Integer, Real, String, or Boolean).';
      } else if (/is not declared|ยังไม่ได้ประกาศ/i.test(cleanMsg)) {
        hint = isTh
          ? 'คำแนะนำ: กรุณาเพิ่มสัญลักษณ์ "ประกาศ" ก่อนใช้งาน หรือหากต้องการแสดงข้อความให้ใส่ "..." ครอบ'
          : 'Tip: Declare the variable first, or enclose literal text in double quotes ("...").';
      } else if (/is already declared|ถูกประกาศไว้แล้ว|ประกาศซ้ำ/i.test(cleanMsg)) {
        hint = isTh
          ? 'คำแนะนำ: ตัวแปรชื่อนี้ถูกประกาศไว้แล้ว กรุณาเปลี่ยนชื่อหรือลบบล็อกที่ซ้ำกัน'
          : 'Tip: This variable name is already declared. Rename it or remove the duplicate.';
      } else if (/before being assigned|ก่อนกำหนดค่า/i.test(cleanMsg)) {
        hint = isTh
          ? 'คำแนะนำ: กรุณารับค่า (ข้อมูลเข้า) หรือกำหนดค่าเริ่มต้นให้ตัวแปรก่อนนำไปคำนวณหรือแสดงผล'
          : 'Tip: Assign a value or read input into the variable before using it.';
      } else if (/division by zero|divide by zero|หารด้วยศูนย์|หารเอาเศษด้วยศูนย์/i.test(cleanMsg)) {
        hint = isTh
          ? 'คำแนะนำ: ไม่สามารถหารด้วยศูนย์ได้ กรุณาตรวจสอบค่าตัวหารก่อนคำนวณ'
          : 'Tip: Division by zero is not allowed. Verify the divisor before dividing.';
      } else if (/คำพูด|quote|invalid|syntax|unexpected|ไม่ถูกต้อง|ไม่สมบูรณ์/i.test(cleanMsg)) {
        hint = isTh
          ? 'คำแนะนำ: ตรวจสอบรูปแบบนิพจน์ให้ถูกต้อง เช่น ปิดเครื่องหมายคำพูดคู่ "..." และวงเล็บให้ครบ'
          : 'Tip: Check your expression syntax, double quotes ("..."), and parentheses.';
      }
      hintEl.textContent = hint;
    }

    modal.inert = false;
    modal.removeAttribute('aria-hidden');
    modal.classList.add('active');
    if (okBtn) {
      setTimeout(() => okBtn.focus(), 60);
    }
  }

  escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}

// Bootstrap application on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  window.flowchartApp = new App();
});
