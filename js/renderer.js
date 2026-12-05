/**
 * Flowchart SVG Renderer
 * Dynamically computes layout and renders an interactive, touch-friendly SVG flowchart.
 * Supports zoom, pan, insert buttons, breakpoint toggles, and execution highlights.
 */

import { i18n } from './i18n.js';

export class FlowchartRenderer {
  constructor(svgElement, model, simulator) {
    this.svg = svgElement;
    this.model = model;
    this.simulator = simulator;

    // Viewport transform (Pan & Zoom)
    this.scale = 1;
    this.panX = 0;
    this.panY = 0;

    // Layout configuration
    this.NODE_WIDTH = 180;
    this.NODE_HEIGHT = 44;
    this.VERT_GAP = 50;
    this.HORIZ_GAP = 44;

    // Active executing node
    this.activeNodeId = null;

    // Event handlers
    this.onNodeClick = () => {};
    this.onAddClick = () => {};
    this.onBreakpointToggle = () => {};
    this.onZoomChange = () => {};

    // Touch & Mouse drag tracking
    this.isDragging = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.lastTouchDist = 0;

    this.initInteraction();
  }

  initInteraction() {
    // Mouse pan & zoom
    this.svg.addEventListener('mousedown', (e) => {
      if (e.target.closest('.interactive-node') || e.target.closest('.insert-btn') || e.target.closest('.bp-dot')) {
        return; // Don't drag if clicking a button/node
      }
      this.isDragging = true;
      this.dragStartX = e.clientX - this.panX;
      this.dragStartY = e.clientY - this.panY;
      this.svg.style.cursor = 'grabbing';
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isDragging) return;
      this.panX = e.clientX - this.dragStartX;
      this.panY = e.clientY - this.dragStartY;
      this.applyTransform();
    });

    window.addEventListener('mouseup', () => {
      if (this.isDragging) {
        this.isDragging = false;
        this.svg.style.cursor = 'grab';
      }
    });

    // Wheel zoom
    this.svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = this.svg.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const zoomFactor = e.deltaY < 0 ? 1.12 : 0.89;
      const newScale = Math.max(0.2, Math.min(3.0, this.scale * zoomFactor));

      // Zoom towards mouse pointer
      this.panX = mouseX - (mouseX - this.panX) * (newScale / this.scale);
      this.panY = mouseY - (mouseY - this.panY) * (newScale / this.scale);
      this.scale = newScale;

      this.applyTransform();
    }, { passive: false });

    // Touch gestures (Pinch to zoom centered at pinch midpoint + touch drag pan)
    let touchStartDist = 0;
    let touchStartScale = 1;
    let pinchAnchorX = 0;
    let pinchAnchorY = 0;

    this.svg.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        const touch = e.touches[0];
        if (e.target.closest('.interactive-node') || e.target.closest('.insert-btn') || e.target.closest('.bp-dot')) return;
        this.isDragging = true;
        this.dragStartX = touch.clientX - this.panX;
        this.dragStartY = touch.clientY - this.panY;
      } else if (e.touches.length === 2) {
        this.isDragging = false;
        const rect = this.svg.getBoundingClientRect();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
        touchStartDist = Math.hypot(dx, dy);
        touchStartScale = this.scale;
        // Store world-space anchor under fingers
        pinchAnchorX = (midX - this.panX) / this.scale;
        pinchAnchorY = (midY - this.panY) / this.scale;
      }
    }, { passive: true });

    this.svg.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1 && this.isDragging) {
        const touch = e.touches[0];
        this.panX = touch.clientX - this.dragStartX;
        this.panY = touch.clientY - this.dragStartY;
        this.applyTransform();
      } else if (e.touches.length === 2 && touchStartDist > 0) {
        const rect = this.svg.getBoundingClientRect();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
        const currentDist = Math.hypot(dx, dy);
        const ratio = currentDist / touchStartDist;
        const newScale = Math.max(0.2, Math.min(3.0, touchStartScale * ratio));
        this.scale = newScale;
        this.panX = midX - pinchAnchorX * newScale;
        this.panY = midY - pinchAnchorY * newScale;
        this.applyTransform();
      }
    }, { passive: true });

    this.svg.addEventListener('touchend', () => {
      this.isDragging = false;
      touchStartDist = 0;
    });

    // Double-click empty canvas to fit-to-screen
    this.svg.addEventListener('dblclick', (e) => {
      if (e.target.closest('.interactive-node') || e.target.closest('.insert-btn') || e.target.closest('.bp-dot')) return;
      this.fitToScreen();
    });

    // Single delegated click handler (registered ONCE to avoid duplicate listeners on re-render)
    this.svg.addEventListener('click', (e) => {
      const bpEl = e.target.closest('.bp-dot, .bp-dot-hover');
      if (bpEl) {
        e.stopPropagation();
        const nodeId = bpEl.getAttribute('data-node-id');
        if (nodeId) this.onBreakpointToggle(nodeId);
        return;
      }

      const nodeEl = e.target.closest('.interactive-node');
      if (nodeEl) {
        e.stopPropagation();
        const nodeId = nodeEl.getAttribute('data-node-id');
        if (nodeId) this.onNodeClick(nodeId);
        return;
      }

      const insertBtn = e.target.closest('.insert-btn');
      if (insertBtn) {
        e.stopPropagation();
        const dataJson = insertBtn.getAttribute('data-insert');
        if (dataJson) {
          try {
            const insertInfo = JSON.parse(decodeURIComponent(dataJson));
            this.onAddClick(insertInfo);
          } catch (err) {
            console.error('Error parsing insertInfo', err);
          }
        }
      }
    });

    this.svg.style.cursor = 'grab';
  }

  applyTransform() {
    const g = this.svg.querySelector('#canvas-content');
    if (g) {
      g.setAttribute('transform', `translate(${this.panX}, ${this.panY}) scale(${this.scale})`);
    }
    this.onZoomChange(this.scale);
  }

  zoomIn() {
    this.scale = Math.min(3.0, this.scale * 1.2);
    this.applyTransform();
  }

  zoomOut() {
    this.scale = Math.max(0.2, this.scale / 1.2);
    this.applyTransform();
  }

  resetZoom() {
    this.scale = 1;
    this.centerView();
  }

  centerView() {
    const rect = this.svg.getBoundingClientRect();
    const bbox = this.lastLayoutBox || { width: 300, height: 400 };
    const totalW = bbox.width + 80;
    this.panX = (rect.width - totalW * this.scale) / 2;
    this.panY = Math.max(20, (rect.height - (bbox.height + 60) * this.scale) / 8);
    this.applyTransform();
  }

  fitToScreen() {
    const rect = this.svg.getBoundingClientRect();
    const bbox = this.lastLayoutBox || { width: 300, height: 400 };
    if (rect.width <= 0 || rect.height <= 0) return;

    const totalW = bbox.width + 80;
    const totalH = bbox.height + 60;
    const scaleX = (rect.width - 40) / totalW;
    const scaleY = (rect.height - 40) / totalH;
    this.scale = Math.max(0.2, Math.min(1.3, Math.min(scaleX, scaleY)));
    this.panX = (rect.width - totalW * this.scale) / 2;
    this.panY = Math.max(20, (rect.height - totalH * this.scale) / 2);
    this.applyTransform();
  }

  setActiveNode(nodeId) {
    this.activeNodeId = nodeId;
    // Fast update without re-layout
    const prev = this.svg.querySelectorAll('.node-active');
    prev.forEach(el => el.classList.remove('node-active'));

    if (nodeId) {
      const activeEl = this.svg.querySelector(`[data-node-id="${nodeId}"]`);
      if (activeEl) {
        activeEl.classList.add('node-active');
      }
    }
  }

  // --- LAYOUT ENGINE ---
  // Recursively measures the tree and computes asymmetric left/right extents so nested branches never overlap
  measureTree(nodeList) {
    if (!nodeList || nodeList.length === 0) {
      return {
        type: 'sequence',
        leftWidth: 36,
        rightWidth: 36,
        width: 72,
        height: 0,
        items: []
      };
    }

    const items = [];
    let totalHeight = 0;
    let maxLeft = this.NODE_WIDTH / 2;
    let maxRight = this.NODE_WIDTH / 2;

    for (let i = 0; i < nodeList.length; i++) {
      const node = nodeList[i];
      const measured = this.measureNode(node);
      items.push(measured);
      totalHeight += measured.height;
      if (i < nodeList.length - 1) {
        totalHeight += this.VERT_GAP; // gap for arrow + insert button
      }
      maxLeft = Math.max(maxLeft, measured.leftWidth);
      maxRight = Math.max(maxRight, measured.rightWidth);
    }

    return {
      type: 'sequence',
      leftWidth: maxLeft,
      rightWidth: maxRight,
      width: maxLeft + maxRight,
      height: totalHeight,
      items
    };
  }

  measureNode(node) {
    switch (node.type) {
      case 'if': {
        const trueLayout = this.measureTree(node.data.trueBranch || []);
        const falseLayout = this.measureTree(node.data.falseBranch || []);
        const minOffset = this.NODE_WIDTH / 2 + 42;
        const leftOffset = Math.max(minOffset, falseLayout.rightWidth + this.HORIZ_GAP);
        const rightOffset = Math.max(minOffset, trueLayout.leftWidth + this.HORIZ_GAP);
        const leftWidth = leftOffset + falseLayout.leftWidth;
        const rightWidth = rightOffset + trueLayout.rightWidth;
        const width = leftWidth + rightWidth;
        const topGap = 34;
        const bottomGap = 36;
        const branchHeight = Math.max(trueLayout.height, falseLayout.height, 44);
        const height = this.NODE_HEIGHT + topGap + branchHeight + bottomGap;
        return {
          node,
          type: 'if',
          width,
          leftWidth,
          rightWidth,
          leftOffset,
          rightOffset,
          topGap,
          bottomGap,
          height,
          trueLayout,
          falseLayout
        };
      }

      case 'while':
      case 'for': {
        const bodyLayout = this.measureTree(node.data.body || []);
        const leftWidth = Math.max(this.NODE_WIDTH / 2 + 34, bodyLayout.leftWidth + 36);
        const rightWidth = Math.max(this.NODE_WIDTH / 2 + 34, bodyLayout.rightWidth + 36);
        const width = leftWidth + rightWidth;
        const height = this.NODE_HEIGHT + 30 + Math.max(bodyLayout.height, 40) + 34;
        return {
          node,
          type: node.type,
          width,
          leftWidth,
          rightWidth,
          height,
          bodyLayout
        };
      }

      case 'do': {
        const bodyLayout = this.measureTree(node.data.body || []);
        const leftWidth = Math.max(this.NODE_WIDTH / 2 + 34, bodyLayout.leftWidth + 36);
        const rightWidth = Math.max(this.NODE_WIDTH / 2 + 34, bodyLayout.rightWidth + 36);
        const width = leftWidth + rightWidth;
        const height = 28 + Math.max(bodyLayout.height, 40) + 30 + this.NODE_HEIGHT;
        return {
          node,
          type: 'do',
          width,
          leftWidth,
          rightWidth,
          height,
          bodyLayout
        };
      }

      default:
        return {
          node,
          type: 'standard',
          leftWidth: this.NODE_WIDTH / 2,
          rightWidth: this.NODE_WIDTH / 2,
          width: this.NODE_WIDTH,
          height: this.NODE_HEIGHT
        };
    }
  }

  // Render the active flowchart (Main or active Function)
  render() {
    const activeNodes = this.model.getActiveNodes();
    const layout = this.measureTree(activeNodes);
    this.lastLayoutBox = layout;

    let svgHtml = `
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#64748b" />
        </marker>
        <marker id="arrow-green" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#10b981" />
        </marker>
        <marker id="arrow-red" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#ef4444" />
        </marker>
        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0" stdDeviation="5" flood-color="#f59e0b" flood-opacity="0.9" />
        </filter>
        <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000000" flood-opacity="0.12" />
        </filter>
      </defs>
      <g id="canvas-content" transform="translate(${this.panX}, ${this.panY}) scale(${this.scale})">
    `;

    // Position tree using asymmetric leftWidth + 40px padding so deeply nested left branches never clip
    const centerX = (layout.leftWidth || layout.width / 2) + 40;
    svgHtml += this.renderSequence(layout, centerX, 30);
    svgHtml += `</g>`;

    this.svg.innerHTML = svgHtml;
  }

  // Render a sequence of nodes along a vertical line
  renderSequence(seqLayout, centerX, startY, parentInsertInfo = null) {
    let out = '';
    let currentY = startY;

    for (let i = 0; i < seqLayout.items.length; i++) {
      const item = seqLayout.items[i];
      const node = item.node;

      // Render node itself
      out += this.renderNodeItem(item, centerX, currentY);

      const nodeBottomY = currentY + item.height;

      // Interactive connecting arrow line and insert button between this node and the next node
      if (i < seqLayout.items.length - 1) {
        const nextY = nodeBottomY + this.VERT_GAP;
        out += this.renderInteractiveArrow(centerX, nodeBottomY, centerX, nextY, {
          targetId: node.id,
          location: 'after'
        });

        currentY = nextY;
      } else {
        currentY = nodeBottomY;
      }
    }

    return out;
  }

  // Render a connector line with arrow (basic)
  renderConnectorLine(x1, y1, x2, y2, color = '#374151', arrowMarker = 'arrow') {
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="2" marker-end="url(#${arrowMarker})" />`;
  }

  // Render an interactive connector arrow line (Standard Style - Clean arrow, NO '+' badge)
  renderInteractiveArrow(x1, y1, x2, y2, targetInfo, color = '#374151', arrowMarker = 'arrow') {
    const dataInfo = encodeURIComponent(JSON.stringify(targetInfo));
    const markerAttr = arrowMarker ? `marker-end="url(#${arrowMarker})"` : '';

    return `
      <g class="connector-arrow-group insert-btn" data-insert='${dataInfo}' style="cursor: pointer;">
        <!-- Invisible wide hit-box line (width 36px) so ANY click on or near the arrow triggers insert -->
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="transparent" stroke-width="36" class="arrow-hit-box" />
        
        <!-- Visible connecting arrow line (glows on hover) -->
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="2.2" ${markerAttr} class="connector-arrow-line" />
      </g>
    `;
  }

  // Render insertion placeholder (for standalone branch points - Clean arrow, NO '+' badge)
  renderInsertButton(cx, cy, targetInfo) {
    const dataInfo = encodeURIComponent(JSON.stringify(targetInfo));
    return `
      <g class="connector-arrow-group insert-btn" data-insert='${dataInfo}' style="cursor: pointer;">
        <!-- Invisible wide hit-box circle -->
        <circle cx="${cx}" cy="${cy}" r="18" fill="transparent" stroke="transparent" class="arrow-hit-box" />
        <line x1="${cx}" y1="${cy - 12}" x2="${cx}" y2="${cy + 12}" stroke="#374151" stroke-width="2" marker-end="url(#arrow)" class="connector-arrow-line" />
      </g>
    `;
  }

  // Render specific node items
  renderNodeItem(item, centerX, y) {
    const node = item.node;

    switch (item.type) {
      case 'if':
        return this.renderIfNode(item, centerX, y);
      case 'while':
        return this.renderWhileNode(item, centerX, y);
      case 'for':
        return this.renderForNode(item, centerX, y);
      case 'do':
        return this.renderDoNode(item, centerX, y);
      default:
        return this.renderStandardNode(node, centerX, y);
    }
  }

  // Render standard shape (Start, End, Declare, Assign, Input, Output, Comment, Call)
  renderStandardNode(node, cx, y) {
    const w = this.NODE_WIDTH;
    const h = this.NODE_HEIGHT;
    const x = cx - w / 2;
    const isActive = this.activeNodeId === node.id;
    const hasBp = this.simulator.hasBreakpoint(node.id);

    let shapeSvg = '';
    let label = '';
    let textColor = '#1e293b';

    switch (node.type) {
      case 'start': {
        // Terminal Start: Modern soft indigo pill (shows Main / เริ่มต้น or custom function signature)
        shapeSvg = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="#eef2ff" stroke="#4f46e5" stroke-width="1.8" filter="url(#shadow)" />`;
        const activeFn = this.model.getActiveFunction();
        if (activeFn) {
          const paramsStr = (activeFn.params || []).map(p => p.name).join(', ');
          label = `${activeFn.name}(${paramsStr})`;
        } else {
          label = i18n.t('nodeMain');
        }
        textColor = '#1e1b4b';
        break;
      }

      case 'end':
        // Terminal Stop: Modern soft indigo pill
        shapeSvg = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="#eef2ff" stroke="#4f46e5" stroke-width="1.8" filter="url(#shadow)" />`;
        label = i18n.t('nodeEnd');
        textColor = '#1e1b4b';
        break;

      case 'declare': {
        // ISO 5807 Internal Storage symbol (Declare): rectangle with top horizontal line and left vertical line
        const formattedNames = String(node.data.name || '')
          .split(',')
          .map(n => n.trim())
          .filter(Boolean)
          .join(', ');
        const localizedType = i18n.typeLabel(node.data.varType);
        const lineStroke = isActive ? '#5eead4' : '#ca8a04';
        shapeSvg = `
          <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0" fill="${isActive ? '#0f766e' : '#fef9c3'}" stroke="${isActive ? '#115e59' : '#ca8a04'}" stroke-width="1.6" filter="url(#shadow)" />
          <line x1="${x}" y1="${y + 9}" x2="${x + w}" y2="${y + 9}" stroke="${lineStroke}" stroke-width="1.4" />
          <line x1="${x + 12}" y1="${y}" x2="${x + 12}" y2="${y + h}" stroke="${lineStroke}" stroke-width="1.4" />
        `;
        label = `${localizedType} ${formattedNames}${node.data.isArray ? `[${node.data.arraySize || 10}]` : ''}`;
        textColor = isActive ? '#ffffff' : '#422006';
        break;
      }

      case 'assign': {
        // ISO 5807 Process symbol (Assign): sharp 90-degree rectangle
        shapeSvg = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0" fill="${isActive ? '#0f766e' : '#fef9c3'}" stroke="${isActive ? '#115e59' : '#ca8a04'}" stroke-width="1.6" filter="url(#shadow)" />`;
        label = `${node.data.variable} = ${node.data.expression}`;
        textColor = isActive ? '#ffffff' : '#422006';
        break;
      }

      case 'input': {
        // Standard Input parallelogram: Modern sky blue
        const slant = 14;
        const points = `${x + slant},${y} ${x + w},${y} ${x + w - slant},${y + h} ${x},${y + h}`;
        shapeSvg = `<polygon points="${points}" fill="${isActive ? '#0f766e' : '#e0f2fe'}" stroke="${isActive ? '#115e59' : '#0284c7'}" stroke-width="${isActive ? 2 : 1.6}" filter="url(#shadow)" />`;
        label = `${i18n.t('nodeInput')} ${node.data.variable}`;
        textColor = isActive ? '#ffffff' : '#0c4a6e';
        break;
      }

      case 'output': {
        // Standard Output parallelogram: Modern emerald mint
        const slant = 14;
        const points = `${x + slant},${y} ${x + w},${y} ${x + w - slant},${y + h} ${x},${y + h}`;
        shapeSvg = `<polygon points="${points}" fill="${isActive ? '#0f766e' : '#d1fae5'}" stroke="${isActive ? '#115e59' : '#059669'}" stroke-width="${isActive ? 2 : 1.6}" filter="url(#shadow)" />`;
        label = node.data.expression ? `${i18n.t('nodeOutput')} ${node.data.expression}` : i18n.t('nodeOutput');
        textColor = isActive ? '#ffffff' : '#064e3b';
        break;
      }

      case 'comment':
        // Comment note: Sharp 90-degree dashed rectangle
        shapeSvg = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0" fill="#f8fafc" stroke="#64748b" stroke-width="1.4" stroke-dasharray="5,3" filter="url(#shadow)" />`;
        label = `// ${node.data.text}`;
        textColor = '#334155';
        break;

      case 'call':
        // Subroutine Call: Sharp 90-degree violet rectangle with double vertical side bars
        shapeSvg = `
          <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0" fill="#f3e8ff" stroke="#7c3aed" stroke-width="1.6" filter="url(#shadow)" />
          <line x1="${x + 12}" y1="${y}" x2="${x + 12}" y2="${y + h}" stroke="#7c3aed" stroke-width="1.4" />
          <line x1="${x + w - 12}" y1="${y}" x2="${x + w - 12}" y2="${y + h}" stroke="#7c3aed" stroke-width="1.4" />
        `;
        label = `${i18n.t('nodeCall')} ${node.data.expression}`;
        textColor = '#4c1d95';
        break;

      // --- TURTLE GRAPHICS ---
      case 'forward': {
        // Chevron arrow pointing right
        const pts = `${x},${y} ${x + w - 16},${y} ${x + w},${y + h / 2} ${x + w - 16},${y + h} ${x},${y + h} ${x + 14},${y + h / 2}`;
        shapeSvg = `<polygon points="${pts}" fill="${isActive ? '#0f766e' : '#d1fae5'}" stroke="${isActive ? '#115e59' : '#059669'}" stroke-width="1.6" filter="url(#shadow)" />`;
        label = `${i18n.t('nodeForward')} ${node.data.expression || 100}`;
        textColor = isActive ? '#ffffff' : '#064e3b';
        break;
      }

      case 'turn': {
        // Double-headed horizontal arrow (<=>)
        const aw = 20;
        const inset = 6;
        const pts = `${x},${y + h / 2} ${x + aw},${y} ${x + aw},${y + inset} ${x + w - aw},${y + inset} ${x + w - aw},${y} ${x + w},${y + h / 2} ${x + w - aw},${y + h} ${x + w - aw},${y + h - inset} ${x + aw},${y + h - inset} ${x + aw},${y + h}`;
        shapeSvg = `<polygon points="${pts}" fill="${isActive ? '#0f766e' : '#fef9c3'}" stroke="${isActive ? '#115e59' : '#ca8a04'}" stroke-width="1.6" filter="url(#shadow)" />`;
        const dirText = i18n.currentLang === 'th' ? (node.data.direction === 'left' ? 'ซ้าย' : 'ขวา') : (node.data.direction === 'left' ? 'Left' : 'Right');
        label = `${i18n.t('nodeTurn')} ${dirText} ${node.data.expression || 90}`;
        textColor = isActive ? '#ffffff' : '#422006';
        break;
      }

      case 'clear': {
        // Rectangle with pointed tab on the right + divider line
        const tabX = x + w - 16;
        const strokeCol = isActive ? '#115e59' : '#059669';
        const pts = `${x},${y} ${tabX},${y} ${x + w},${y + 10} ${x + w},${y + h - 10} ${tabX},${y + h} ${x},${y + h}`;
        shapeSvg = `
          <polygon points="${pts}" fill="${isActive ? '#0f766e' : '#d1fae5'}" stroke="${strokeCol}" stroke-width="1.6" filter="url(#shadow)" />
          <line x1="${tabX}" y1="${y}" x2="${tabX}" y2="${y + h}" stroke="${isActive ? '#5eead4' : '#059669'}" stroke-width="1.4" />
        `;
        label = i18n.t('nodeClear');
        textColor = isActive ? '#ffffff' : '#064e3b';
        break;
      }

      case 'home': {
        // House pentagon (pitched roof at top)
        const pts = `${x + w / 2},${y} ${x + w},${y + 12} ${x + w},${y + h} ${x},${y + h} ${x},${y + 12}`;
        shapeSvg = `<polygon points="${pts}" fill="${isActive ? '#0f766e' : '#fef9c3'}" stroke="${isActive ? '#115e59' : '#ca8a04'}" stroke-width="1.6" filter="url(#shadow)" />`;
        label = i18n.t('nodeHome');
        textColor = isActive ? '#ffffff' : '#422006';
        break;
      }

      case 'pen': {
        // Pencil shape pointing right with left bar & collar bar
        const tipX = x + w - 16;
        const lineCol = isActive ? '#5eead4' : '#ca8a04';
        const pts = `${x},${y} ${tipX},${y} ${x + w},${y + h / 2} ${tipX},${y + h} ${x},${y + h}`;
        shapeSvg = `
          <polygon points="${pts}" fill="${isActive ? '#0f766e' : '#fef9c3'}" stroke="${isActive ? '#115e59' : '#ca8a04'}" stroke-width="1.6" filter="url(#shadow)" />
          <line x1="${x + 12}" y1="${y}" x2="${x + 12}" y2="${y + h}" stroke="${lineCol}" stroke-width="1.4" />
          <line x1="${tipX}" y1="${y}" x2="${tipX}" y2="${y + h}" stroke="${lineCol}" stroke-width="1.4" />
        `;
        const penState = node.data.mode === 'up' ? i18n.t('penUp') : i18n.t('penDown');
        label = `${i18n.t('nodePen')} ${penState}`;
        textColor = isActive ? '#ffffff' : '#422006';
        break;
      }

      // --- FILES ---
      case 'read': {
        // Rounded left arc + concave right arc (Direct-access / File Read)
        const r = h / 2;
        const d = `M ${x + r} ${y} L ${x + w} ${y} Q ${x + w - 16} ${y + r} ${x + w} ${y + h} L ${x + r} ${y + h} Q ${x} ${y + h} ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;
        shapeSvg = `<path d="${d}" fill="${isActive ? '#0f766e' : '#e0f2fe'}" stroke="${isActive ? '#115e59' : '#0284c7'}" stroke-width="1.6" filter="url(#shadow)" />`;
        label = `${i18n.t('nodeRead')} ${node.data.variable || 'line'}`;
        textColor = isActive ? '#ffffff' : '#0c4a6e';
        break;
      }

      case 'write': {
        // Rounded left arc + concave right arc (File Write)
        const r = h / 2;
        const d = `M ${x + r} ${y} L ${x + w} ${y} Q ${x + w - 16} ${y + r} ${x + w} ${y + h} L ${x + r} ${y + h} Q ${x} ${y + h} ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;
        shapeSvg = `<path d="${d}" fill="${isActive ? '#0f766e' : '#d1fae5'}" stroke="${isActive ? '#115e59' : '#059669'}" stroke-width="1.6" filter="url(#shadow)" />`;
        label = `${i18n.t('nodeWrite')} ${node.data.expression || 'data'}`;
        textColor = isActive ? '#ffffff' : '#064e3b';
        break;
      }

      case 'open': {
        // Folded top-left corner + concave right arc (File Open)
        const fold = 14;
        const r = h / 2;
        const lineCol = isActive ? '#5eead4' : '#ca8a04';
        const d = `M ${x + fold} ${y} L ${x + w} ${y} Q ${x + w - 16} ${y + r} ${x + w} ${y + h} L ${x} ${y + h} L ${x} ${y + fold} Z`;
        shapeSvg = `
          <path d="${d}" fill="${isActive ? '#0f766e' : '#fef9c3'}" stroke="${isActive ? '#115e59' : '#ca8a04'}" stroke-width="1.6" filter="url(#shadow)" />
          <path d="M ${x + fold} ${y} L ${x + fold} ${y + fold} L ${x} ${y + fold}" fill="none" stroke="${lineCol}" stroke-width="1.4" />
        `;
        label = `${i18n.t('nodeOpen')} ${node.data.filename || '"data.txt"'}`;
        textColor = isActive ? '#ffffff' : '#422006';
        break;
      }

      case 'close': {
        // Rounded left arc + folded top-right corner (File Close)
        const fold = 14;
        const r = h / 2;
        const lineCol = isActive ? '#5eead4' : '#ca8a04';
        const d = `M ${x + r} ${y} L ${x + w - fold} ${y} L ${x + w} ${y + fold} L ${x + w} ${y + h} L ${x + r} ${y + h} Q ${x} ${y + h} ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;
        shapeSvg = `
          <path d="${d}" fill="${isActive ? '#0f766e' : '#fef9c3'}" stroke="${isActive ? '#115e59' : '#ca8a04'}" stroke-width="1.6" filter="url(#shadow)" />
          <path d="M ${x + w - fold} ${y} L ${x + w - fold} ${y + fold} L ${x + w} ${y + fold}" fill="none" stroke="${lineCol}" stroke-width="1.4" />
        `;
        label = `${i18n.t('nodeClose')} ${node.data.filename || '"data.txt"'}`;
        textColor = isActive ? '#ffffff' : '#422006';
        break;
      }
    }

    // Breakpoint: Red octagon for flexible lookup
    const bpX = x - 14;
    const bpY = y + h / 2;
    const octR = 6;
    const octD = 2.4;
    const octPts = `${bpX - octR + octD},${bpY - octR} ${bpX + octR - octD},${bpY - octR} ${bpX + octR},${bpY - octR + octD} ${bpX + octR},${bpY + octR - octD} ${bpX + octR - octD},${bpY + octR} ${bpX - octR + octD},${bpY + octR} ${bpX - octR},${bpY + octR - octD} ${bpX - octR},${bpY - octR + octD}`;

    const bpElement = hasBp
      ? `<polygon points="${octPts}" fill="#ef4444" stroke="#b91c1c" stroke-width="1" class="bp-dot" data-node-id="${node.id}" />`
      : `<circle cx="${bpX}" cy="${bpY}" r="4" fill="transparent" class="bp-dot-hover" data-node-id="${node.id}" />`;

    const activeHalo = isActive
      ? `<rect x="${x - 5}" y="${y - 5}" width="${w + 10}" height="${h + 10}" rx="10" fill="none" stroke="#f59e0b" stroke-width="3.5" filter="url(#glow)" class="node-active-halo" />`
      : '';

    // Fit text cleanly inside shape with smooth font-size scaling
    const displayLabel = label.length > 29 ? label.substring(0, 27) + '...' : label;
    const fontSize = displayLabel.length > 23 ? 11 : (displayLabel.length > 18 ? 11.8 : 12.5);
    let textX = cx;
    let textY = y + h / 2 + 4.5;
    if (node.type === 'declare') {
      textX = cx + 6;
      textY = y + h / 2 + 8;
    } else if (node.type === 'clear') {
      textX = cx - 7;
    } else if (node.type === 'home') {
      textY = y + h / 2 + 8;
    } else if (node.type === 'pen') {
      textX = cx - 2;
    }

    return `
      <g class="interactive-node ${isActive ? 'node-active' : ''}" data-node-id="${node.id}">
        ${activeHalo}
        ${shapeSvg}
        <text x="${textX}" y="${textY}" text-anchor="middle" fill="${textColor}" font-size="${fontSize}" font-weight="600" font-family="system-ui, -apple-system, sans-serif" pointer-events="none">${this.escapeXml(displayLabel)}</text>
        ${bpElement}
      </g>
    `;
  }

  // Render IF decision block (Decision layout: False on Left, True on Right)
  renderIfNode(item, cx, y) {
    const node = item.node;
    const w = this.NODE_WIDTH;
    const h = this.NODE_HEIGHT;
    const halfH = h / 2;
    const isActive = this.activeNodeId === node.id;
    const hasBp = this.simulator.hasBreakpoint(node.id);

    // Diamond points (Decision diamond: Soft pink/coral diamond with dark red border and text)
    const diamondPts = `${cx},${y} ${cx + w / 2},${y + halfH} ${cx},${y + h} ${cx - w / 2},${y + halfH}`;

    // Layout branches: Layout: False is on the Left, True is on the Right!
    const falseLayout = item.falseLayout;
    const trueLayout = item.trueLayout;
    const falseNodes = node.data.falseBranch || [];
    const trueNodes = node.data.trueBranch || [];

    // Asymmetric branch centers computed by measureNode (prevents overlap in deeply nested Ifs)
    const leftBranchX = cx - item.leftOffset;
    const rightBranchX = cx + item.rightOffset;
    const branchesTopY = y + h + item.topGap;
    const joinY = y + item.height;
    const joinDotY = joinY - 12;

    const bpX = cx - w / 2 - 14;
    const bpY = y + halfH;
    const octR = 6;
    const octD = 2.4;
    const octPts = `${bpX - octR + octD},${bpY - octR} ${bpX + octR - octD},${bpY - octR} ${bpX + octR},${bpY - octR + octD} ${bpX + octR},${bpY + octR - octD} ${bpX + octR - octD},${bpY + octR} ${bpX - octR + octD},${bpY + octR} ${bpX - octR},${bpY + octR - octD} ${bpX - octR},${bpY - octR + octD}`;

    const condLabel = (node.data.condition || '').length > 18
      ? node.data.condition.substring(0, 16) + '...'
      : (node.data.condition || '');

    let out = `
      <g class="interactive-node ${isActive ? 'node-active' : ''}" data-node-id="${node.id}">
        ${isActive ? `<polygon points="${diamondPts}" fill="none" stroke="#f59e0b" stroke-width="4" filter="url(#glow)" />` : ''}
        <polygon points="${diamondPts}" fill="${isActive ? '#0f766e' : '#ffe4e6'}" stroke="${isActive ? '#115e59' : '#e11d48'}" stroke-width="${isActive ? 2 : 1.6}" filter="url(#shadow)" />
        <text x="${cx}" y="${y + halfH + 4.5}" text-anchor="middle" fill="${isActive ? '#ffffff' : '#881337'}" font-size="12" font-weight="600" font-family="system-ui, -apple-system, sans-serif" pointer-events="none">${this.escapeXml(condLabel)}</text>
        ${hasBp ? `<polygon points="${octPts}" fill="#ef4444" stroke="#b91c1c" stroke-width="1" class="bp-dot" data-node-id="${node.id}" />` : ''}
      </g>
    `;

    // Horizontal arms from Diamond to False (Left) and True (Right) with localized labels
    const exitY = y + halfH;
    out += `<path d="M ${cx - w / 2} ${exitY} L ${leftBranchX} ${exitY}" fill="none" stroke="#374151" stroke-width="2" />`;
    out += `<text x="${cx - w / 2 - 22}" y="${exitY - 7}" text-anchor="end" fill="#374151" font-size="12" font-weight="600">${this.escapeXml(i18n.t('branchFalse'))}</text>`;

    out += `<path d="M ${cx + w / 2} ${exitY} L ${rightBranchX} ${exitY}" fill="none" stroke="#374151" stroke-width="2" />`;
    out += `<text x="${cx + w / 2 + 22}" y="${exitY - 7}" text-anchor="start" fill="#374151" font-size="12" font-weight="600">${this.escapeXml(i18n.t('branchTrue'))}</text>`;

    // --- False Branch (Left) ---
    if (falseNodes.length > 0) {
      // Interactive entry arrow into first node of False branch
      out += this.renderInteractiveArrow(leftBranchX, exitY, leftBranchX, branchesTopY, {
        targetId: node.id,
        location: 'falseBranch',
        index: 0
      });
      out += this.renderSequence(falseLayout, leftBranchX, branchesTopY);
      const falseBottomY = branchesTopY + falseLayout.height;
      // Interactive exit line below last node of False branch (allows inserting another shape after)
      out += this.renderInteractiveArrow(leftBranchX, falseBottomY, leftBranchX, joinDotY, {
        targetId: node.id,
        location: 'falseBranch',
        index: falseNodes.length
      }, '#374151', null);
    } else {
      // Empty False branch: continuous clickable vertical arrow from arm to join
      out += this.renderInteractiveArrow(leftBranchX, exitY, leftBranchX, joinDotY, {
        targetId: node.id,
        location: 'falseBranch',
        index: 0
      }, '#374151', null);
    }
    // Horizontal join arm from False branch into central join dot
    out += `<path d="M ${leftBranchX} ${joinDotY} L ${cx - 6} ${joinDotY}" fill="none" stroke="#374151" stroke-width="2" marker-end="url(#arrow)" />`;

    // --- True Branch (Right) ---
    if (trueNodes.length > 0) {
      // Interactive entry arrow into first node of True branch
      out += this.renderInteractiveArrow(rightBranchX, exitY, rightBranchX, branchesTopY, {
        targetId: node.id,
        location: 'trueBranch',
        index: 0
      });
      out += this.renderSequence(trueLayout, rightBranchX, branchesTopY);
      const trueBottomY = branchesTopY + trueLayout.height;
      // Interactive exit line below last node of True branch
      out += this.renderInteractiveArrow(rightBranchX, trueBottomY, rightBranchX, joinDotY, {
        targetId: node.id,
        location: 'trueBranch',
        index: trueNodes.length
      }, '#374151', null);
    } else {
      // Empty True branch: continuous clickable vertical arrow from arm to join
      out += this.renderInteractiveArrow(rightBranchX, exitY, rightBranchX, joinDotY, {
        targetId: node.id,
        location: 'trueBranch',
        index: 0
      }, '#374151', null);
    }
    // Horizontal join arm from True branch into central join dot
    out += `<path d="M ${rightBranchX} ${joinDotY} L ${cx + 6} ${joinDotY}" fill="none" stroke="#374151" stroke-width="2" marker-end="url(#arrow)" />`;

    // Join circle dot & bottom stem
    out += `<line x1="${cx}" y1="${joinDotY + 5}" x2="${cx}" y2="${joinY}" stroke="#475569" stroke-width="2" />`;
    out += `<circle cx="${cx}" cy="${joinDotY}" r="5" fill="#e0e7ff" stroke="#4f46e5" stroke-width="1.8" />`;

    return out;
  }

  // Render WHILE loop block (Loop block: Soft peach hexagon with orange border)
  renderWhileNode(item, cx, y) {
    const node = item.node;
    const w = this.NODE_WIDTH;
    const h = this.NODE_HEIGHT;
    const isActive = this.activeNodeId === node.id;
    const bodyNodes = node.data.body || [];

    // Loop hexagon with pointed horizontal ends <   >
    const slant = 14;
    const pts = `${cx - w / 2},${y + h / 2} ${cx - w / 2 + slant},${y} ${cx + w / 2 - slant},${y} ${cx + w / 2},${y + h / 2} ${cx + w / 2 - slant},${y + h} ${cx - w / 2 + slant},${y + h}`;
    const bodyTopY = y + h + 30;
    const bodyLayout = item.bodyLayout;
    const hasBp = this.simulator.hasBreakpoint(node.id);
    const bpX = cx - w / 2 - 14;
    const bpY = y + h / 2;
    const octR = 6, octD = 2.4;
    const octPts = `${bpX - octR + octD},${bpY - octR} ${bpX + octR - octD},${bpY - octR} ${bpX + octR},${bpY - octR + octD} ${bpX + octR},${bpY + octR - octD} ${bpX + octR - octD},${bpY + octR} ${bpX - octR + octD},${bpY + octR} ${bpX - octR},${bpY + octR - octD} ${bpX - octR},${bpY - octR + octD}`;
    const bpEl = hasBp
      ? `<polygon points="${octPts}" fill="#ef4444" stroke="#b91c1c" stroke-width="1" class="bp-dot" data-node-id="${node.id}" />`
      : `<circle cx="${bpX}" cy="${bpY}" r="4" fill="transparent" class="bp-dot-hover" data-node-id="${node.id}" />`;
    const rawWhileLabel = `${i18n.t('shapeWhile')} ${node.data.condition || ''}`.trim();
    const whileLabel = rawWhileLabel.length > 24 ? rawWhileLabel.substring(0, 22) + '...' : rawWhileLabel;

    let out = `
      <g class="interactive-node ${isActive ? 'node-active' : ''}" data-node-id="${node.id}">
        ${isActive ? `<polygon points="${pts}" fill="none" stroke="#f59e0b" stroke-width="4" filter="url(#glow)" />` : ''}
        <polygon points="${pts}" fill="${isActive ? '#0f766e' : '#ffedd5'}" stroke="${isActive ? '#115e59' : '#ea580c'}" stroke-width="1.6" filter="url(#shadow)" />
        <text x="${cx}" y="${y + h / 2 + 4.5}" text-anchor="middle" fill="${isActive ? '#ffffff' : '#7c2d12'}" font-size="12" font-weight="600" font-family="system-ui, -apple-system, sans-serif" pointer-events="none">${this.escapeXml(whileLabel)}</text>
        ${bpEl}
      </g>
    `;

    // True branch goes down through body (interactive to insert at start of body)
    out += this.renderInteractiveArrow(cx, y + h, cx, bodyTopY, {
      targetId: node.id,
      location: 'body',
      index: 0
    }, '#16a34a', 'arrow-green');
    out += `<text x="${cx + 12}" y="${y + h + 16}" fill="#16a34a" font-size="11" font-weight="700">${this.escapeXml(i18n.t('branchTrue'))}</text>`;

    const bodyBottomY = bodyTopY + Math.max(bodyLayout.height, 40);
    if (bodyNodes.length > 0) {
      out += this.renderSequence(bodyLayout, cx, bodyTopY);
      out += this.renderInteractiveArrow(cx, bodyTopY + bodyLayout.height, cx, bodyBottomY + 14, {
        targetId: node.id,
        location: 'body',
        index: bodyNodes.length
      }, '#ed8936', null);
    } else {
      out += this.renderInteractiveArrow(cx, bodyTopY, cx, bodyBottomY + 14, {
        targetId: node.id,
        location: 'body',
        index: 0
      }, '#ed8936', null);
    }

    // Loop back arrow from bottom of body back to left of While
    const loopReturnY = bodyBottomY + 14;
    const loopReturnX = cx - item.leftWidth + 10;
    out += `<path d="M ${cx} ${loopReturnY} L ${loopReturnX} ${loopReturnY} L ${loopReturnX} ${y + h / 2} L ${cx - w / 2} ${y + h / 2}" fill="none" stroke="#ed8936" stroke-width="2" marker-end="url(#arrow)" />`;

    // False exit line from right side of While block going down to exit point
    const exitX = cx + item.rightWidth - 10;
    const exitY = y + item.height;
    out += `<path d="M ${cx + w / 2} ${y + h / 2} L ${exitX} ${y + h / 2} L ${exitX} ${exitY - 10} L ${cx} ${exitY - 10} L ${cx} ${exitY}" fill="none" stroke="#dc2626" stroke-width="2" />`;
    out += `<text x="${cx + w / 2 + 10}" y="${y + h / 2 - 6}" fill="#dc2626" font-size="11" font-weight="700">${this.escapeXml(i18n.t('branchFalse'))}</text>`;

    return out;
  }

  // Render FOR loop block (Loop block: Soft peach hexagon with orange border)
  renderForNode(item, cx, y) {
    const node = item.node;
    const w = this.NODE_WIDTH;
    const h = this.NODE_HEIGHT;
    const isActive = this.activeNodeId === node.id;
    const bodyNodes = node.data.body || [];

    const slant = 14;
    const pts = `${cx - w / 2},${y + h / 2} ${cx - w / 2 + slant},${y} ${cx + w / 2 - slant},${y} ${cx + w / 2},${y + h / 2} ${cx + w / 2 - slant},${y + h} ${cx - w / 2 + slant},${y + h}`;
    const bodyTopY = y + h + 30;
    const bodyLayout = item.bodyLayout;
    const dir = node.data.direction === 'dec' ? '-' : '+';
    const rawForLabel = `${i18n.t('shapeFor')} ${node.data.variable}=${node.data.start}..${node.data.end} (${dir}${node.data.step || 1})`;
    const forLabel = rawForLabel.length > 26 ? rawForLabel.substring(0, 24) + '...' : rawForLabel;
    const hasBp = this.simulator.hasBreakpoint(node.id);
    const bpX = cx - w / 2 - 14;
    const bpY = y + h / 2;
    const octR = 6, octD = 2.4;
    const octPts = `${bpX - octR + octD},${bpY - octR} ${bpX + octR - octD},${bpY - octR} ${bpX + octR},${bpY - octR + octD} ${bpX + octR},${bpY + octR - octD} ${bpX + octR - octD},${bpY + octR} ${bpX - octR + octD},${bpY + octR} ${bpX - octR},${bpY + octR - octD} ${bpX - octR},${bpY - octR + octD}`;
    const bpEl = hasBp
      ? `<polygon points="${octPts}" fill="#ef4444" stroke="#b91c1c" stroke-width="1" class="bp-dot" data-node-id="${node.id}" />`
      : `<circle cx="${bpX}" cy="${bpY}" r="4" fill="transparent" class="bp-dot-hover" data-node-id="${node.id}" />`;

    let out = `
      <g class="interactive-node ${isActive ? 'node-active' : ''}" data-node-id="${node.id}">
        ${isActive ? `<polygon points="${pts}" fill="none" stroke="#f59e0b" stroke-width="4" filter="url(#glow)" />` : ''}
        <polygon points="${pts}" fill="${isActive ? '#0f766e' : '#ffedd5'}" stroke="${isActive ? '#115e59' : '#ea580c'}" stroke-width="1.6" filter="url(#shadow)" />
        <text x="${cx}" y="${y + h / 2 + 4.5}" text-anchor="middle" fill="${isActive ? '#ffffff' : '#7c2d12'}" font-size="11.5" font-weight="600" font-family="system-ui, -apple-system, sans-serif" pointer-events="none">${this.escapeXml(forLabel)}</text>
        ${bpEl}
      </g>
    `;

    // Loop body
    out += this.renderInteractiveArrow(cx, y + h, cx, bodyTopY, {
      targetId: node.id,
      location: 'body',
      index: 0
    }, '#16a34a', 'arrow-green');
    out += `<text x="${cx + 12}" y="${y + h + 16}" fill="#16a34a" font-size="11" font-weight="700">${this.escapeXml(i18n.t('branchNext'))}</text>`;

    const bodyBottomY = bodyTopY + Math.max(bodyLayout.height, 40);
    if (bodyNodes.length > 0) {
      out += this.renderSequence(bodyLayout, cx, bodyTopY);
      out += this.renderInteractiveArrow(cx, bodyTopY + bodyLayout.height, cx, bodyBottomY + 14, {
        targetId: node.id,
        location: 'body',
        index: bodyNodes.length
      }, '#ed8936', null);
    } else {
      out += this.renderInteractiveArrow(cx, bodyTopY, cx, bodyBottomY + 14, {
        targetId: node.id,
        location: 'body',
        index: 0
      }, '#ed8936', null);
    }

    // Loop back arrow
    const loopReturnY = bodyBottomY + 14;
    const loopReturnX = cx - item.leftWidth + 10;
    out += `<path d="M ${cx} ${loopReturnY} L ${loopReturnX} ${loopReturnY} L ${loopReturnX} ${y + h / 2} L ${cx - w / 2} ${y + h / 2}" fill="none" stroke="#ed8936" stroke-width="2" marker-end="url(#arrow)" />`;

    // Exit line when done
    const exitX = cx + item.rightWidth - 10;
    const exitY = y + item.height;
    out += `<path d="M ${cx + w / 2} ${y + h / 2} L ${exitX} ${y + h / 2} L ${exitX} ${exitY - 10} L ${cx} ${exitY - 10} L ${cx} ${exitY}" fill="none" stroke="#dc2626" stroke-width="2" />`;
    out += `<text x="${cx + w / 2 + 10}" y="${y + h / 2 - 6}" fill="#dc2626" font-size="11" font-weight="700">${this.escapeXml(i18n.t('branchDone'))}</text>`;

    return out;
  }

  // Render DO-WHILE loop block (Loop block: Soft peach hexagon at bottom)
  renderDoNode(item, cx, y) {
    const node = item.node;
    const w = this.NODE_WIDTH;
    const h = this.NODE_HEIGHT;
    const isActive = this.activeNodeId === node.id;
    const bodyNodes = node.data.body || [];

    const bodyTopY = y + 28;
    const bodyLayout = item.bodyLayout;
    const condY = y + item.height - h;

    let out = '';

    // Loop start entry
    out += `<circle cx="${cx}" cy="${y + 8}" r="4" fill="#ed8936" />`;
    out += this.renderInteractiveArrow(cx, y + 8, cx, bodyTopY, {
      targetId: node.id,
      location: 'body',
      index: 0
    });

    if (bodyNodes.length > 0) {
      out += this.renderSequence(bodyLayout, cx, bodyTopY);
      const bodyBottomY = bodyTopY + bodyLayout.height;
      out += this.renderInteractiveArrow(cx, bodyBottomY, cx, condY, {
        targetId: node.id,
        location: 'body',
        index: bodyNodes.length
      });
    } else {
      out += this.renderInteractiveArrow(cx, bodyTopY, cx, condY, {
        targetId: node.id,
        location: 'body',
        index: 0
      });
    }

    // Condition hexagon at bottom
    const slant = 14;
    const pts = `${cx - w / 2},${condY + h / 2} ${cx - w / 2 + slant},${condY} ${cx + w / 2 - slant},${condY} ${cx + w / 2},${condY + h / 2} ${cx + w / 2 - slant},${condY + h} ${cx - w / 2 + slant},${condY + h}`;
    const hasBp = this.simulator.hasBreakpoint(node.id);
    const bpX = cx - w / 2 - 14;
    const bpY = condY + h / 2;
    const octR = 6, octD = 2.4;
    const octPts = `${bpX - octR + octD},${bpY - octR} ${bpX + octR - octD},${bpY - octR} ${bpX + octR},${bpY - octR + octD} ${bpX + octR},${bpY + octR - octD} ${bpX + octR - octD},${bpY + octR} ${bpX - octR + octD},${bpY + octR} ${bpX - octR},${bpY + octR - octD} ${bpX - octR},${bpY - octR + octD}`;
    const bpEl = hasBp
      ? `<polygon points="${octPts}" fill="#ef4444" stroke="#b91c1c" stroke-width="1" class="bp-dot" data-node-id="${node.id}" />`
      : `<circle cx="${bpX}" cy="${bpY}" r="4" fill="transparent" class="bp-dot-hover" data-node-id="${node.id}" />`;
    const rawDoLabel = `${i18n.t('shapeDo')} ${node.data.condition || ''}`.trim();
    const doLabel = rawDoLabel.length > 24 ? rawDoLabel.substring(0, 22) + '...' : rawDoLabel;

    out += `
      <g class="interactive-node ${isActive ? 'node-active' : ''}" data-node-id="${node.id}">
        ${isActive ? `<polygon points="${pts}" fill="none" stroke="#f59e0b" stroke-width="4" filter="url(#glow)" />` : ''}
        <polygon points="${pts}" fill="${isActive ? '#0f766e' : '#ffedd5'}" stroke="${isActive ? '#115e59' : '#ea580c'}" stroke-width="1.6" filter="url(#shadow)" />
        <text x="${cx}" y="${condY + h / 2 + 4.5}" text-anchor="middle" fill="${isActive ? '#ffffff' : '#7c2d12'}" font-size="12" font-weight="600" font-family="system-ui, -apple-system, sans-serif" pointer-events="none">${this.escapeXml(doLabel)}</text>
        ${bpEl}
      </g>
    `;

    // Loop back arrow (True condition)
    const loopReturnX = cx - item.leftWidth + 10;
    out += `<path d="M ${cx - w / 2} ${condY + h / 2} L ${loopReturnX} ${condY + h / 2} L ${loopReturnX} ${y + 8} L ${cx - 6} ${y + 8}" fill="none" stroke="#ed8936" stroke-width="2" marker-end="url(#arrow)" />`;
    out += `<text x="${loopReturnX + 8}" y="${condY + h / 2 - 6}" fill="#16a34a" font-size="11" font-weight="700">${this.escapeXml(i18n.t('branchTrue'))}</text>`;
    out += `<text x="${cx + 12}" y="${condY + h + 14}" fill="#dc2626" font-size="11" font-weight="700">${this.escapeXml(i18n.t('branchFalse'))}</text>`;

    return out;
  }

  // Kept for backward compatibility; all SVG click listeners are delegated once in initInteraction()
  bindEvents() {}

  escapeXml(unsafe) {
    if (!unsafe) return '';
    return String(unsafe)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  // Export clean standalone vector SVG string
  exportToSVG() {
    const svgClone = this.svg.cloneNode(true);
    const bbox = this.lastLayoutBox || { width: 600, height: 800 };
    const width = Math.ceil(bbox.width + 80);
    const height = Math.ceil(bbox.height + 80);

    svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svgClone.setAttribute('width', width);
    svgClone.setAttribute('height', height);
    svgClone.setAttribute('viewBox', `0 0 ${width} ${height}`);

    // Add clean solid white background rect
    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('width', '100%');
    bgRect.setAttribute('height', '100%');
    bgRect.setAttribute('fill', '#ffffff');
    svgClone.insertBefore(bgRect, svgClone.firstChild);

    const g = svgClone.querySelector('#canvas-content');
    if (g) {
      g.setAttribute('transform', `translate(0, 10) scale(1)`);
    }
    return new XMLSerializer().serializeToString(svgClone);
  }

  // Export current SVG to high-resolution PNG Data URL
  exportToPNG(scale = 2) {
    return new Promise((resolve, reject) => {
      try {
        const svgClone = this.svg.cloneNode(true);
        const bbox = this.lastLayoutBox || { width: 600, height: 800 };
        const width = bbox.width + 80;
        const height = bbox.height + 80;

        svgClone.setAttribute('width', width);
        svgClone.setAttribute('height', height);
        svgClone.setAttribute('viewBox', `0 0 ${width} ${height}`);

        const g = svgClone.querySelector('#canvas-content');
        if (g) {
          g.setAttribute('transform', `translate(0, 10) scale(1)`);
        }

        const svgData = new XMLSerializer().serializeToString(svgClone);
        const canvas = document.createElement('canvas');
        canvas.width = width * scale;
        canvas.height = height * scale;
        const ctx = canvas.getContext('2d');
        ctx.scale(scale, scale);

        // White background
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);

        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = (e) => reject(e);
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgData);
      } catch (err) {
        reject(err);
      }
    });
  }
}
