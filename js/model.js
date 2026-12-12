/**
 * Flowchart Data Model
 * Handles the AST representation (Main + custom Subroutines/Functions),
 * node creation, insertion, deletion, Undo/Redo history, and serialization.
 */

import { i18n } from './i18n.js';

export class FlowchartModel {
  constructor() {
    this.program = this.createDefaultProgram();
    this.activeFunctionId = 'main'; // 'main' or custom function id
    this.listeners = [];
    this.undoStack = [];
    this.redoStack = [];
    this.maxHistory = 50;
  }

  _snapshot() {
    return JSON.stringify({
      program: this.program,
      activeFunctionId: this.activeFunctionId
    });
  }

  pushHistory() {
    const snap = this._snapshot();
    if (this.undoStack.length > 0 && this.undoStack[this.undoStack.length - 1] === snap) {
      return;
    }
    this.undoStack.push(snap);
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  canUndo() {
    return this.undoStack.length > 0;
  }

  canRedo() {
    return this.redoStack.length > 0;
  }

  undo() {
    if (!this.canUndo()) return false;
    this.redoStack.push(this._snapshot());
    const state = JSON.parse(this.undoStack.pop());
    this.program = state.program;
    if (!Array.isArray(this.program.functions)) this.program.functions = [];
    this.activeFunctionId = this._ensureValidActiveFn(state.activeFunctionId);
    this.notify();
    return true;
  }

  redo() {
    if (!this.canRedo()) return false;
    this.undoStack.push(this._snapshot());
    const state = JSON.parse(this.redoStack.pop());
    this.program = state.program;
    if (!Array.isArray(this.program.functions)) this.program.functions = [];
    this.activeFunctionId = this._ensureValidActiveFn(state.activeFunctionId);
    this.notify();
    return true;
  }

  _ensureValidActiveFn(fnId) {
    if (!fnId || fnId === 'main') return 'main';
    const exists = (this.program.functions || []).some(f => f.id === fnId);
    return exists ? fnId : 'main';
  }

  subscribe(listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  notify() {
    this.listeners.forEach(fn => fn(this.program));
  }

  static generateId() {
    return 'node_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now().toString(36);
  }

  createDefaultProgram() {
    return {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: FlowchartModel.generateId(), type: 'start', data: { name: 'Main' } },
        { id: FlowchartModel.generateId(), type: 'end', data: {} }
      ],
      functions: []
    };
  }

  // --- MULTI-FUNCTION (SUBROUTINE) MANAGEMENT ---
  getFunctions() {
    if (!Array.isArray(this.program.functions)) {
      this.program.functions = [];
    }
    return this.program.functions;
  }

  getActiveFunction() {
    if (this.activeFunctionId === 'main') return null;
    return this.getFunctions().find(f => f.id === this.activeFunctionId) || null;
  }

  getActiveNodes() {
    const fn = this.getActiveFunction();
    return fn ? fn.nodes : this.program.nodes;
  }

  setActiveFunction(fnId) {
    const next = this._ensureValidActiveFn(fnId);
    if (this.activeFunctionId !== next) {
      this.activeFunctionId = next;
      this.notify();
    }
  }

  findFunctionByName(name) {
    const target = String(name || '').trim().toLowerCase();
    return this.getFunctions().find(f => f.name.toLowerCase() === target) || null;
  }

  addFunction(name, params = []) {
    this.pushHistory();
    const fnId = 'fn_' + Math.random().toString(36).substring(2, 8) + '_' + Date.now().toString(36);
    const fn = {
      id: fnId,
      name: String(name).trim(),
      params: params.map(p => ({ name: p.name.trim(), varType: p.varType || 'Integer' })),
      nodes: [
        { id: FlowchartModel.generateId(), type: 'start', data: { name: String(name).trim() } },
        { id: FlowchartModel.generateId(), type: 'end', data: {} }
      ]
    };
    this.getFunctions().push(fn);
    this.activeFunctionId = fnId;
    this.notify();
    return fn;
  }

  deleteFunction(fnId) {
    const fns = this.getFunctions();
    const idx = fns.findIndex(f => f.id === fnId);
    if (idx === -1) return false;
    this.pushHistory();
    fns.splice(idx, 1);
    if (this.activeFunctionId === fnId) {
      this.activeFunctionId = 'main';
    }
    this.notify();
    return true;
  }

  // Creates a new node by type
  static createNode(type, props = {}) {
    const id = FlowchartModel.generateId();
    let data = {};

    switch (type) {
      case 'declare':
        data = {
          name: props.name || 'x',
          varType: props.varType || 'Integer',
          isArray: props.isArray || false,
          arraySize: props.arraySize || '10'
        };
        break;

      case 'assign':
        data = {
          variable: props.variable || 'x',
          expression: props.expression || '0'
        };
        break;

      case 'input':
        data = {
          variable: props.variable || 'x',
          prompt: props.prompt || ''
        };
        break;

      case 'output':
        data = {
          expression: props.expression !== undefined ? props.expression : '',
          newline: props.newline !== undefined ? props.newline : true
        };
        break;

      case 'if':
        data = {
          condition: props.condition || 'x > 0',
          trueBranch: props.trueBranch || [],
          falseBranch: props.falseBranch || []
        };
        break;

      case 'while':
        data = {
          condition: props.condition || 'x < 10',
          body: props.body || []
        };
        break;

      case 'for':
        data = {
          variable: props.variable || 'i',
          start: props.start || '1',
          end: props.end || '10',
          step: props.step || '1',
          direction: props.direction || 'inc',
          body: props.body || []
        };
        break;

      case 'do':
        data = {
          condition: props.condition || 'x < 10',
          body: props.body || []
        };
        break;

      case 'comment':
        data = { text: props.text || (i18n.currentLang === 'th' ? 'เขียนหมายเหตุที่นี่...' : 'Write your note here...') };
        break;

      case 'call':
        data = { expression: props.expression || 'greet()' };
        break;

      // Turtle Graphics
      case 'forward':
        data = { expression: props.expression || '100' };
        break;

      case 'turn':
        data = { direction: props.direction || 'right', expression: props.expression || '90' };
        break;

      case 'clear':
        data = {};
        break;

      case 'home':
        data = {};
        break;

      case 'pen':
        data = { mode: props.mode || 'down' };
        break;

      // File I/O
      case 'open':
        data = { filename: props.filename || '"data.txt"', mode: props.mode || 'write' };
        break;

      case 'close':
        data = { filename: props.filename || '"data.txt"' };
        break;

      case 'read':
        data = { variable: props.variable || 'line' };
        break;

      case 'write':
        data = { expression: props.expression || '"output line"' };
        break;

      default:
        throw new Error(`Unknown node type: ${type}`);
    }

    return { id, type, data };
  }

  static cloneNode(node) {
    return JSON.parse(JSON.stringify(node), (key, value) => {
      if (key === 'id') return FlowchartModel.generateId();
      return value;
    });
  }

  // Find a node by ID across Main AND all custom Functions
  findNode(id) {
    const inMain = this._findInList(this.program.nodes, id);
    if (inMain) return inMain;
    for (const fn of this.getFunctions()) {
      const inFn = this._findInList(fn.nodes, id);
      if (inFn) return inFn;
    }
    return null;
  }

  _findInList(nodes, id) {
    for (let i = 0; i < (nodes || []).length; i++) {
      const node = nodes[i];
      if (node.id === id) {
        return { node, list: nodes, index: i };
      }
      if (node.type === 'if') {
        const foundTrue = this._findInList(node.data.trueBranch, id);
        if (foundTrue) return foundTrue;
        const foundFalse = this._findInList(node.data.falseBranch, id);
        if (foundFalse) return foundFalse;
      } else if (node.type === 'while' || node.type === 'for' || node.type === 'do') {
        const foundBody = this._findInList(node.data.body, id);
        if (foundBody) return foundBody;
      }
    }
    return null;
  }

  insertAt(insertionPoint, newNode) {
    const { targetId, location, index } = insertionPoint;

    if (location === 'mainList') {
      this.pushHistory();
      const activeList = this.getActiveNodes();
      const idx = index !== undefined ? index : activeList.length - 1;
      activeList.splice(idx, 0, newNode);
      this.notify();
      return true;
    }

    const found = this.findNode(targetId);
    if (!found) return false;

    this.pushHistory();
    if (location === 'after') {
      found.list.splice(found.index + 1, 0, newNode);
    } else if (location === 'before') {
      found.list.splice(found.index, 0, newNode);
    } else if (location === 'trueBranch' && found.node.type === 'if') {
      const idx = index !== undefined ? index : found.node.data.trueBranch.length;
      found.node.data.trueBranch.splice(idx, 0, newNode);
    } else if (location === 'falseBranch' && found.node.type === 'if') {
      const idx = index !== undefined ? index : found.node.data.falseBranch.length;
      found.node.data.falseBranch.splice(idx, 0, newNode);
    } else if (location === 'body' && (found.node.type === 'while' || found.node.type === 'for' || found.node.type === 'do')) {
      const idx = index !== undefined ? index : found.node.data.body.length;
      found.node.data.body.splice(idx, 0, newNode);
    }

    this.notify();
    return true;
  }

  deleteNode(id) {
    const found = this.findNode(id);
    if (!found) return false;
    if (found.node.type === 'start' || found.node.type === 'end') {
      return false;
    }
    this.pushHistory();
    found.list.splice(found.index, 1);
    this.notify();
    return true;
  }

  updateNode(id, newData) {
    const found = this.findNode(id);
    if (!found) return false;
    this.pushHistory();
    found.node.data = { ...found.node.data, ...newData };
    this.notify();
    return true;
  }

  moveNode(id, direction) {
    const found = this.findNode(id);
    if (!found) return false;
    const { list, index } = found;

    if (direction === 'up' && index > 1) {
      this.pushHistory();
      const temp = list[index];
      list[index] = list[index - 1];
      list[index - 1] = temp;
      this.notify();
      return true;
    } else if (direction === 'down' && index < list.length - 2) {
      this.pushHistory();
      const temp = list[index];
      list[index] = list[index + 1];
      list[index + 1] = temp;
      this.notify();
      return true;
    }
    return false;
  }

  clear() {
    this.pushHistory();
    this.program = this.createDefaultProgram();
    this.activeFunctionId = 'main';
    this.notify();
  }

  toJSON() {
    return JSON.stringify(this.program, null, 2);
  }

  static VALID_NODE_TYPES = new Set([
    'start', 'end', 'declare', 'assign', 'input', 'output',
    'if', 'while', 'for', 'do', 'comment', 'call',
    'forward', 'turn', 'clear', 'home', 'pen',
    'read', 'write', 'open', 'close'
  ]);

  static validateNodeList(nodes, pathLabel = 'nodes') {
    if (!Array.isArray(nodes)) {
      return `Invalid ${pathLabel}: expected an array.`;
    }
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!node || typeof node !== 'object' || Array.isArray(node)) {
        return `Invalid node at ${pathLabel}[${i}]: expected an object.`;
      }
      if (typeof node.id !== 'string' || !node.id.trim()) {
        return `Invalid node at ${pathLabel}[${i}]: missing valid "id".`;
      }
      if (typeof node.type !== 'string' || !FlowchartModel.VALID_NODE_TYPES.has(node.type)) {
        return `Invalid node at ${pathLabel}[${i}]: unsupported type "${String(node.type)}".`;
      }
      if (!node.data || typeof node.data !== 'object' || Array.isArray(node.data)) {
        return `Invalid node at ${pathLabel}[${i}]: missing valid "data" object.`;
      }
      if (node.type === 'if') {
        if (node.data.trueBranch !== undefined) {
          const err = FlowchartModel.validateNodeList(node.data.trueBranch, `${pathLabel}[${i}].data.trueBranch`);
          if (err) return err;
        }
        if (node.data.falseBranch !== undefined) {
          const err = FlowchartModel.validateNodeList(node.data.falseBranch, `${pathLabel}[${i}].data.falseBranch`);
          if (err) return err;
        }
      } else if (node.type === 'while' || node.type === 'for' || node.type === 'do') {
        if (node.data.body !== undefined) {
          const err = FlowchartModel.validateNodeList(node.data.body, `${pathLabel}[${i}].data.body`);
          if (err) return err;
        }
      }
    }
    return null;
  }

  static validateProgramData(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return 'Root flowchart data must be a JSON object.';
    }
    if (!Array.isArray(parsed.nodes) || parsed.nodes.length < 2) {
      return 'Flowchart must contain a "nodes" array with at least Start and End.';
    }
    const rootErr = FlowchartModel.validateNodeList(parsed.nodes, 'nodes');
    if (rootErr) return rootErr;

    if (parsed.functions !== undefined) {
      if (!Array.isArray(parsed.functions)) {
        return 'Invalid "functions": expected an array.';
      }
      for (let i = 0; i < parsed.functions.length; i++) {
        const fn = parsed.functions[i];
        if (!fn || typeof fn !== 'object' || Array.isArray(fn)) {
          return `Invalid function at functions[${i}].`;
        }
        if (typeof fn.id !== 'string' || !fn.id.trim()) {
          return `Invalid function at functions[${i}]: missing valid "id".`;
        }
        if (typeof fn.name !== 'string' || !fn.name.trim()) {
          return `Invalid function at functions[${i}]: missing valid "name".`;
        }
        if (!Array.isArray(fn.nodes) || fn.nodes.length < 2) {
          return `Invalid function "${fn.name}": missing valid "nodes" array.`;
        }
        const fnErr = FlowchartModel.validateNodeList(fn.nodes, `functions[${i}].nodes`);
        if (fnErr) return fnErr;
      }
    }
    return null;
  }

  loadJSON(jsonStr, recordHistory = false) {
    this.lastLoadError = null;
    try {
      const parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
      const validationErr = FlowchartModel.validateProgramData(parsed);
      if (validationErr) {
        this.lastLoadError = validationErr;
        console.error('Invalid flowchart JSON:', validationErr);
        return false;
      }
      if (recordHistory) this.pushHistory();
      if (!Array.isArray(parsed.functions)) parsed.functions = [];
      this.program = parsed;
      this.activeFunctionId = 'main';
      this.notify();
      return true;
    } catch (e) {
      this.lastLoadError = e.message;
      console.error('Failed to parse flowchart JSON', e);
      return false;
    }
  }
}
