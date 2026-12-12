/**
 * Flowchart Simulator Engine (9.5/10 Pro Edition)
 * Features:
 * - Pre-Run Static Validation + Static Type Checking (AST-based)
 * - Lexical Block Scoping inside Loops/Branches + Real Multi-Function Call Stack (`Call`)
 * - Real Turtle Graphics Engine (`forward`, `turn`, `clear`, `home`, `pen`)
 * - Real Virtual File I/O Engine (`open`, `close`, `read`, `write`)
 * - Strict Runtime Type Enforcement, Stepping, Breakpoints, and Console I/O
 */

import { Evaluator } from './evaluator.js';
import { i18n } from './i18n.js';
import { validateDeclareNames, validateIdentifier, validateTargetVariable } from './validator.js';

export class Simulator {
  constructor(model) {
    this.model = model;
    this.variables = {}; // Current active scope variables
    this.status = 'idle'; // 'idle' | 'running' | 'paused' | 'waiting_input' | 'finished' | 'error'
    this.speed = 400;
    this.batchSize = 500;
    this._inBatch = false;
    this._dirtyVars = false;
    this._dirtyTurtle = false;
    this._dirtyFiles = false;
    this._pendingOutputs = [];
    this.breakpoints = new Set();
    this.currentNodeId = null;
    this.stepCount = 0;
    this.maxSteps = 100000;
    this.maxCallDepth = 200;

    // Execution frame stack & Call Stack depth
    this.stack = [];
    this.callDepth = 0;
    this.timer = null;
    this.inputResolver = null;

    // Real Turtle Graphics State
    this.turtle = this.createInitialTurtleState();

    // Real Virtual File System State
    this.virtualFiles = new Map(); // filename -> string[]
    this.openFiles = new Map();    // filename -> { mode: 'read' | 'write', cursor: number }
    this.activeFileName = null;

    // Evaluator bound to current scope
    this.evaluator = new Evaluator((name) => this.getVariable(name));

    // Callbacks
    this.onStatusChange = () => {};
    this.onNodeHighlight = () => {};
    this.onVariableUpdate = () => {};
    this.onOutput = () => {};
    this.onOutputBatch = null;
    this.onInputRequest = () => {};
    this.onError = () => {};
    this.onClearConsole = () => {};
    this.onTurtleUpdate = () => {};
    this.onFilesUpdate = () => {};
    this.onFunctionSwitch = () => {};
  }

  createInitialTurtleState() {
    return {
      x: 0,
      y: 0,
      angle: -90, // Facing Up (North)
      penDown: true,
      color: '#2563eb',
      segments: []
    };
  }

  getVirtualFilesSnapshot() {
    const list = [];
    for (const [name, lines] of this.virtualFiles.entries()) {
      const handle = this.openFiles.get(name);
      list.push({
        name,
        lines: [...lines],
        isOpen: !!handle,
        mode: handle ? handle.mode : null
      });
    }
    return list;
  }

  setVirtualFileContent(filename, textContent) {
    const clean = String(filename || '').trim();
    if (!clean) return;
    const lines = String(textContent ?? '').split(/\r?\n/);
    this.virtualFiles.set(clean, lines);
    this.onFilesUpdate(this.getVirtualFilesSnapshot());
  }

  getVariable(name) {
    const key = String(name || '').toLowerCase();
    for (const k in this.variables) {
      if (k.toLowerCase() === key) {
        return this.variables[k];
      }
    }
    return null;
  }

  setVariable(name, value, isFromUserInput = false) {
    const isTh = i18n.currentLang === 'th';
    const existing = this.getVariable(name);
    if (!existing) {
      throw new Error(isTh
        ? `ยังไม่ได้ประกาศตัวแปร '${name}' กรุณาประกาศตัวแปรก่อนใช้งาน`
        : `Variable '${name}' is not declared. Please declare it before use.`);
    }
    if (existing.isArray) {
      throw new Error(isTh
        ? `ไม่สามารถกำหนดค่าเดี่ยวให้ตัวแปรอาร์เรย์ '${existing.name}' ได้โดยตรง (ต้องระบุดัชนี เช่น ${existing.name}[0])`
        : `Cannot assign a scalar value directly to array '${existing.name}' (specify an index like ${existing.name}[0]).`);
    }
    const casted = Evaluator.castToType(value, existing.type, isFromUserInput);
    existing.value = casted;
    existing.lastModified = Date.now();
    this._notifyVariableUpdate(existing.name, existing);
    return casted;
  }

  setArrayElement(name, index, value, isFromUserInput = false) {
    const isTh = i18n.currentLang === 'th';
    const existing = this.getVariable(name);
    if (!existing) {
      throw new Error(isTh ? `ยังไม่ได้ประกาศอาร์เรย์ '${name}'` : `Array '${name}' is not declared.`);
    }
    if (!existing.isArray) {
      throw new Error(isTh ? `ตัวแปร '${existing.name}' ไม่ใช่ชนิดอาร์เรย์` : `'${existing.name}' is not an array.`);
    }
    if (typeof index !== 'number' || !Number.isFinite(index)) {
      throw new Error(isTh ? `ดัชนีอาร์เรย์ต้องเป็นตัวเลขเท่านั้น` : `Array index must be a number.`);
    }
    const idx = Math.floor(index);
    if (idx < 0 || idx >= existing.arrayData.length) {
      throw new Error(isTh
        ? `ดัชนีอาร์เรย์เกินขอบเขต: ดัชนี ${idx} จากขนาด ${existing.arrayData.length}`
        : `Array index out of bounds: index ${idx}, size ${existing.arrayData.length}`);
    }
    const casted = Evaluator.castToType(value, existing.type, isFromUserInput);
    existing.arrayData[idx] = casted;
    existing.lastModified = Date.now();
    this._notifyVariableUpdate(existing.name, existing);
    return casted;
  }

  toggleBreakpoint(nodeId) {
    if (this.breakpoints.has(nodeId)) this.breakpoints.delete(nodeId);
    else this.breakpoints.add(nodeId);
  }

  hasBreakpoint(nodeId) {
    return this.breakpoints.has(nodeId);
  }

  setSpeed(ms) {
    this.speed = Math.max(0, Math.min(2000, ms));
  }

  _notifyVariableUpdate(name, val) {
    if (this._inBatch) {
      this._dirtyVars = true;
      return;
    }
    this.onVariableUpdate(name, val);
  }

  _notifyTurtleUpdate() {
    if (this._inBatch) {
      this._dirtyTurtle = true;
      return;
    }
    this.onTurtleUpdate(this.turtle);
  }

  _notifyFilesUpdate() {
    if (this._inBatch) {
      this._dirtyFiles = true;
      return;
    }
    this.onFilesUpdate(this.getVirtualFilesSnapshot());
  }

  _notifyOutput(text, newline) {
    if (this._inBatch) {
      this._pendingOutputs.push({ text, newline });
      return;
    }
    this.onOutput(text, newline);
  }

  _notifyNodeHighlight(nodeId) {
    if (this._inBatch) return;
    this.onNodeHighlight(nodeId);
  }

  _flushBatchUi(highlightNodeId) {
    this._inBatch = false;
    if (this._pendingOutputs.length > 0) {
      const batch = this._pendingOutputs;
      this._pendingOutputs = [];
      if (typeof this.onOutputBatch === 'function') {
        this.onOutputBatch(batch);
      } else {
        for (const item of batch) {
          this.onOutput(item.text, item.newline);
        }
      }
    }
    if (this._dirtyVars) {
      this._dirtyVars = false;
      this.onVariableUpdate(null, null);
    }
    if (this._dirtyTurtle) {
      this._dirtyTurtle = false;
      this.onTurtleUpdate(this.turtle);
    }
    if (this._dirtyFiles) {
      this._dirtyFiles = false;
      this.onFilesUpdate(this.getVirtualFilesSnapshot());
    }
    if (highlightNodeId !== undefined) {
      this.onNodeHighlight(highlightNodeId);
    }
  }

  reset() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this._inBatch = false;
    this._dirtyVars = false;
    this._dirtyTurtle = false;
    this._dirtyFiles = false;
    this._pendingOutputs = [];
    this.variables = {};
    this.stack = [];
    this.callDepth = 0;
    this.currentNodeId = null;
    this.stepCount = 0;
    this.inputResolver = null;
    this.openFiles.clear();
    this.activeFileName = null;
    this.setStatus('idle');
    this.onNodeHighlight(null);
  }

  resetTurtle() {
    this.turtle = this.createInitialTurtleState();
    this.onTurtleUpdate(this.turtle);
  }

  setStatus(status) {
    this.status = status;
    this.onStatusChange(status);
  }

  /**
   * Parse a Call expression like `drawSquare(100, 4)` or `greet()`
   * Returns { valid, fnName, argExprs, error }
   */
  static parseCallExpression(rawExpr) {
    const isTh = i18n.currentLang === 'th';
    const s = String(rawExpr || '').trim();
    const match = s.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*\((.*)\)$/);
    if (!match) {
      return {
        valid: false,
        error: isTh
          ? `รูปแบบการเรียกฟังก์ชัน '${s}' ไม่ถูกต้อง (ตัวอย่างที่ถูกต้อง: myFunc() หรือ add(a, b))`
          : `Invalid Call syntax '${s}' (expected format: myFunc() or add(a, b)).`
      };
    }
    const fnName = match[1];
    const argsRaw = match[2].trim();
    const argExprs = [];
    if (argsRaw) {
      let cur = '';
      let depth = 0;
      let inQuote = null;
      for (let i = 0; i < argsRaw.length; i++) {
        const ch = argsRaw[i];
        if (inQuote) {
          cur += ch;
          if (ch === '\\' && i + 1 < argsRaw.length) cur += argsRaw[++i];
          else if (ch === inQuote) inQuote = null;
        } else if (ch === '"') {
          inQuote = ch;
          cur += ch;
        } else if (ch === '(' || ch === '[') {
          depth++;
          cur += ch;
        } else if (ch === ')' || ch === ']') {
          depth--;
          cur += ch;
        } else if (ch === ',' && depth === 0) {
          if (!cur.trim()) {
            return { valid: false, error: isTh ? 'พบพารามิเตอร์ว่างในคำสั่ง Call' : 'Empty argument in Call.' };
          }
          argExprs.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      if (!cur.trim()) {
        return { valid: false, error: isTh ? 'พบเครื่องหมายจุลภาคเกินในคำสั่ง Call' : 'Trailing comma in Call.' };
      }
      argExprs.push(cur.trim());
    }
    return { valid: true, fnName, argExprs };
  }

  /**
   * Pre-Run Static Program Validator + Static Type Checker!
   * Validates Main AND all defined Functions before executing Step 1.
   */
  validateProgram() {
    const mainRes = this._validateFunctionNodes(this.model.program.nodes, []);
    if (!mainRes.valid) return mainRes;

    for (const fn of this.model.getFunctions()) {
      const fnRes = this._validateFunctionNodes(fn.nodes, fn.params || []);
      if (!fnRes.valid) return fnRes;
    }
    return { valid: true };
  }

  _validateFunctionNodes(rootNodes, params = []) {
    const isTh = i18n.currentLang === 'th';
    const declared = new Map();

    for (const p of params) {
      const check = validateIdentifier(p.name);
      if (!check.valid) return { valid: false, nodeId: null, error: check.error };
      declared.set(check.name.toLowerCase(), {
        name: check.name,
        varType: p.varType || 'Integer',
        isArray: false
      });
    }

    const validateExprAndType = (expr, nodeId, emptyMsg, isOutputContext = false) => {
      if (expr === undefined || expr === null || String(expr).trim() === '') {
        return { valid: false, nodeId, error: emptyMsg };
      }
      const syntax = Evaluator.validateSyntax(expr);
      if (!syntax.valid) return { valid: false, nodeId, error: syntax.error };

      for (const v of syntax.referencedVars) {
        if (!declared.has(v.toLowerCase())) {
          return {
            valid: false,
            nodeId,
            error: isOutputContext
              ? (isTh
                ? `ยังไม่ได้ประกาศตัวแปร '${v}' (หากต้องการแสดงข้อความ กรุณาใส่ "${v}" ครอบ)`
                : `Variable '${v}' is not declared. (To display text, enclose it in quotes: "${v}")`)
              : (isTh
                ? `ยังไม่ได้ประกาศตัวแปร '${v}' กรุณาเพิ่มสัญลักษณ์ "ประกาศ" ก่อนใช้งาน`
                : `Variable '${v}' is not declared. Please declare it before use.`)
          };
        }
      }

      // Static Type Inference check
      const typeRes = Evaluator.inferType(syntax.ast, declared);
      if (!typeRes.valid) {
        return { valid: false, nodeId, error: typeRes.error };
      }
      return { valid: true, type: typeRes.type };
    };

    const validateList = (nodes) => {
      for (const node of nodes || []) {
        switch (node.type) {
          case 'declare': {
            const dec = validateDeclareNames(node.data.name);
            if (!dec.valid) return { valid: false, nodeId: node.id, error: dec.error };
            if (node.data.isArray) {
              const sizeRes = validateExprAndType(
                node.data.arraySize,
                node.id,
                isTh ? 'กรุณาระบุขนาดของอาร์เรย์' : 'Array size cannot be empty.'
              );
              if (!sizeRes.valid) return sizeRes;
              if (sizeRes.type !== 'Integer' && sizeRes.type !== 'Real') {
                return { valid: false, nodeId: node.id, error: isTh ? 'ขนาดของอาร์เรย์ต้องเป็นตัวเลขเท่านั้น' : 'Array size must be numeric.' };
              }
            }
            for (const varName of dec.names) {
              const lower = varName.toLowerCase();
              if (declared.has(lower)) {
                return {
                  valid: false,
                  nodeId: node.id,
                  error: isTh
                    ? `ตัวแปร '${varName}' ถูกประกาศซ้ำ (ประกาศไว้แล้วในขอบเขตนี้)`
                    : `Variable '${varName}' is already declared in this scope.`
                };
              }
              declared.set(lower, {
                name: varName,
                varType: node.data.varType || 'Integer',
                isArray: Boolean(node.data.isArray)
              });
            }
            break;
          }

          case 'input': {
            const target = validateTargetVariable(node.data.variable, true);
            if (!target.valid) return { valid: false, nodeId: node.id, error: target.error };
            const info = declared.get(target.baseName.toLowerCase());
            if (!info) {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `ยังไม่ได้ประกาศตัวแปร '${target.baseName}' ก่อนรับข้อมูลเข้า`
                  : `Variable '${target.baseName}' is not declared before Input.`
              };
            }
            if (target.isArray) {
              if (!info.isArray) {
                return { valid: false, nodeId: node.id, error: isTh ? `ตัวแปร '${info.name}' ไม่ใช่ชนิดอาร์เรย์` : `Variable '${info.name}' is not an array.` };
              }
              const idxRes = validateExprAndType(target.indexExpr, node.id, isTh ? 'กรุณาระบุตำแหน่งดัชนีอาร์เรย์' : 'Array index cannot be empty.');
              if (!idxRes.valid) return idxRes;
              if (idxRes.type !== 'Integer' && idxRes.type !== 'Real') {
                return { valid: false, nodeId: node.id, error: isTh ? 'ดัชนีอาร์เรย์ต้องเป็นตัวเลขเท่านั้น' : 'Array index must be numeric.' };
              }
            } else if (info.isArray) {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `ไม่สามารถรับค่ารวมเข้าสู่อาร์เรย์ '${info.name}' โดยไม่ระบุดัชนีได้ (เช่น ${info.name}[i])`
                  : `Cannot read input directly into array '${info.name}' without an index.`
              };
            }
            break;
          }

          case 'assign': {
            const target = validateTargetVariable(node.data.variable, true);
            if (!target.valid) return { valid: false, nodeId: node.id, error: target.error };
            const info = declared.get(target.baseName.toLowerCase());
            if (!info) {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `ยังไม่ได้ประกาศตัวแปร '${target.baseName}' ก่อนกำหนดค่า`
                  : `Variable '${target.baseName}' is not declared before Assign.`
              };
            }
            if (target.isArray) {
              if (!info.isArray) {
                return { valid: false, nodeId: node.id, error: isTh ? `ตัวแปร '${info.name}' ไม่ใช่ชนิดอาร์เรย์` : `Variable '${info.name}' is not an array.` };
              }
              const idxRes = validateExprAndType(target.indexExpr, node.id, isTh ? 'กรุณาระบุตำแหน่งดัชนีอาร์เรย์' : 'Array index cannot be empty.');
              if (!idxRes.valid) return idxRes;
              if (idxRes.type !== 'Integer' && idxRes.type !== 'Real') {
                return { valid: false, nodeId: node.id, error: isTh ? 'ดัชนีอาร์เรย์ต้องเป็นตัวเลขเท่านั้น' : 'Array index must be numeric.' };
              }
            } else if (info.isArray) {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `ไม่สามารถกำหนดค่าเดี่ยวให้อาร์เรย์ '${info.name}' โดยไม่ระบุดัชนีได้ (เช่น ${info.name}[0])`
                  : `Cannot assign directly to array '${info.name}' without an index.`
              };
            }

            const exprRes = validateExprAndType(
              node.data.expression,
              node.id,
              isTh ? 'กรุณาระบุนิพจน์หรือค่าที่จะกำหนด' : 'Assign expression cannot be empty.'
            );
            if (!exprRes.valid) return exprRes;

            // Static assignment type compatibility check!
            if (!Evaluator.isAssignableType(exprRes.type, info.varType)) {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `ชนิดข้อมูลไม่ตรงกัน: ไม่สามารถกำหนดค่าชนิด ${i18n.typeLabel(exprRes.type)} ให้ตัวแปร '${info.name}' ชนิด ${i18n.typeLabel(info.varType)} ได้`
                  : `Type mismatch: Cannot assign ${exprRes.type} expression to '${info.name}' (${info.varType}).`
              };
            }
            break;
          }

          case 'output': {
            const outRes = validateExprAndType(
              node.data.expression,
              node.id,
              isTh ? 'คำสั่งแสดงผลยังไม่ได้ระบุค่าหรือข้อความที่ต้องการแสดง' : 'Output expression cannot be empty.',
              true
            );
            if (!outRes.valid) return outRes;
            break;
          }

          case 'if': {
            const condRes = validateExprAndType(
              node.data.condition,
              node.id,
              isTh ? 'กรุณาระบุเงื่อนไขของคำสั่ง "ถ้า"' : 'If condition cannot be empty.'
            );
            if (!condRes.valid) return condRes;
            if (condRes.type !== 'Boolean') {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `เงื่อนไขของ "ถ้า" ต้องเป็นค่าความจริง (บูลีน) เท่านั้น เช่น x >= 50 (ได้รับชนิด ${i18n.typeLabel(condRes.type)})`
                  : `If condition must be Boolean (got ${condRes.type}).`
              };
            }

            const snapBefore = new Map(declared);
            const tRes = validateList(node.data.trueBranch);
            if (!tRes.valid) return tRes;
            declared.clear();
            for (const [k, v] of snapBefore) declared.set(k, v);

            const fRes = validateList(node.data.falseBranch);
            if (!fRes.valid) return fRes;
            declared.clear();
            for (const [k, v] of snapBefore) declared.set(k, v);
            break;
          }

          case 'while':
          case 'do': {
            const condRes = validateExprAndType(
              node.data.condition,
              node.id,
              isTh ? 'กรุณาระบุเงื่อนไขการวนซ้ำ' : 'Loop condition cannot be empty.'
            );
            if (!condRes.valid) return condRes;
            if (condRes.type !== 'Boolean') {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `เงื่อนไขการวนซ้ำต้องเป็นค่าความจริง (บูลีน) เท่านั้น เช่น i <= 10 (ได้รับชนิด ${i18n.typeLabel(condRes.type)})`
                  : `Loop condition must be Boolean (got ${condRes.type}).`
              };
            }
            const snapBefore = new Map(declared);
            const bRes = validateList(node.data.body);
            if (!bRes.valid) return bRes;
            declared.clear();
            for (const [k, v] of snapBefore) declared.set(k, v);
            break;
          }

          case 'for': {
            const idCheck = validateIdentifier(node.data.variable);
            if (!idCheck.valid) return { valid: false, nodeId: node.id, error: idCheck.error };
            const info = declared.get(idCheck.name.toLowerCase());
            if (!info) {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `ยังไม่ได้ประกาศตัวแปรนับรอบ '${idCheck.name}' สำหรับคำสั่งวนซ้ำแบบ "สำหรับ"`
                  : `For loop variable '${idCheck.name}' is not declared.`
              };
            }
            if (info.isArray || (info.varType !== 'Integer' && info.varType !== 'Real')) {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `ตัวแปรนับรอบ '${info.name}' ต้องเป็นชนิดจำนวนเต็มหรือจำนวนจริงเท่านั้น`
                  : `For loop counter '${info.name}' must be Integer or Real.`
              };
            }
            for (const [val, label] of [
              [node.data.start, isTh ? 'ค่าเริ่มต้น' : 'Start'],
              [node.data.end, isTh ? 'ค่าสิ้นสุด' : 'End'],
              [node.data.step || '1', isTh ? 'ขนาดก้าว' : 'Step']
            ]) {
              const r = validateExprAndType(val, node.id, `${label} cannot be empty.`);
              if (!r.valid) return r;
              if (r.type !== 'Integer' && r.type !== 'Real') {
                return { valid: false, nodeId: node.id, error: isTh ? `${label}ของลูปต้องเป็นตัวเลขเท่านั้น` : `${label} of For loop must be numeric.` };
              }
            }
            const snapBefore = new Map(declared);
            const bRes = validateList(node.data.body);
            if (!bRes.valid) return bRes;
            declared.clear();
            for (const [k, v] of snapBefore) declared.set(k, v);
            break;
          }

          case 'call': {
            const parsed = Simulator.parseCallExpression(node.data.expression);
            if (!parsed.valid) return { valid: false, nodeId: node.id, error: parsed.error };
            const targetFn = this.model.findFunctionByName(parsed.fnName);
            if (!targetFn) {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `ไม่พบฟังก์ชัน '${parsed.fnName}()' กรุณาสร้างฟังก์ชันย่อยก่อนเรียกใช้งาน`
                  : `Function '${parsed.fnName}()' is not defined. Create it using "+ New Function" first.`
              };
            }
            const expectedParams = targetFn.params || [];
            if (parsed.argExprs.length !== expectedParams.length) {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `ฟังก์ชัน '${targetFn.name}()' ต้องการพารามิเตอร์ ${expectedParams.length} ค่า แต่ส่งมา ${parsed.argExprs.length} ค่า`
                  : `Function '${targetFn.name}()' expects ${expectedParams.length} argument(s), got ${parsed.argExprs.length}.`
              };
            }
            for (let i = 0; i < parsed.argExprs.length; i++) {
              const argRes = validateExprAndType(parsed.argExprs[i], node.id, isTh ? 'พารามิเตอร์ว่าง' : 'Empty argument.');
              if (!argRes.valid) return argRes;
              if (!Evaluator.isAssignableType(argRes.type, expectedParams[i].varType)) {
                return {
                  valid: false,
                  nodeId: node.id,
                  error: isTh
                    ? `พารามิเตอร์ '${expectedParams[i].name}' ของ '${targetFn.name}()' ต้องการชนิด ${i18n.typeLabel(expectedParams[i].varType)} แต่ได้รับชนิด ${i18n.typeLabel(argRes.type)}`
                    : `Argument '${expectedParams[i].name}' of '${targetFn.name}()' expects ${expectedParams[i].varType}, got ${argRes.type}.`
                };
              }
            }
            break;
          }

          case 'forward':
          case 'turn': {
            const res = validateExprAndType(
              node.data.expression,
              node.id,
              isTh ? 'กรุณาระบุระยะทางหรือมุมองศา' : 'Numeric value expression cannot be empty.'
            );
            if (!res.valid) return res;
            if (res.type !== 'Integer' && res.type !== 'Real') {
              return { valid: false, nodeId: node.id, error: isTh ? 'ระยะทางและมุมองศาต้องเป็นตัวเลขเท่านั้น' : 'Distance and angle must be numeric.' };
            }
            break;
          }

          case 'read': {
            const target = validateTargetVariable(node.data.variable, true);
            if (!target.valid) return { valid: false, nodeId: node.id, error: target.error };
            const info = declared.get(target.baseName.toLowerCase());
            if (!info) {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `ยังไม่ได้ประกาศตัวแปร '${target.baseName}' สำหรับคำสั่งอ่านไฟล์`
                  : `Variable '${target.baseName}' is not declared for Read.`
              };
            }
            if (target.isArray) {
              if (!info.isArray) {
                return { valid: false, nodeId: node.id, error: isTh ? `ตัวแปร '${info.name}' ไม่ใช่ชนิดอาร์เรย์` : `Variable '${info.name}' is not an array.` };
              }
              const idxRes = validateExprAndType(target.indexExpr, node.id, isTh ? 'กรุณาระบุตำแหน่งดัชนีอาร์เรย์' : 'Array index cannot be empty.');
              if (!idxRes.valid) return idxRes;
              if (idxRes.type !== 'Integer' && idxRes.type !== 'Real') {
                return { valid: false, nodeId: node.id, error: isTh ? 'ดัชนีอาร์เรย์ต้องเป็นตัวเลขเท่านั้น' : 'Array index must be numeric.' };
              }
            } else if (info.isArray) {
              return {
                valid: false,
                nodeId: node.id,
                error: isTh
                  ? `ไม่สามารถอ่านไฟล์เข้าสู่อาร์เรย์ '${info.name}' โดยไม่ระบุดัชนีได้ (เช่น ${info.name}[i])`
                  : `Cannot read directly into array '${info.name}' without an index (e.g. ${info.name}[i]).`
              };
            }
            break;
          }

          case 'write': {
            const res = validateExprAndType(
              node.data.expression,
              node.id,
              isTh ? 'กรุณาระบุข้อมูลหรือข้อความที่จะเขียนลงไฟล์' : 'Write expression cannot be empty.',
              true
            );
            if (!res.valid) return res;
            break;
          }

          case 'open':
          case 'close': {
            const res = validateExprAndType(
              node.data.filename,
              node.id,
              isTh ? 'กรุณาระบุชื่อไฟล์ (เช่น "data.txt")' : 'Filename expression cannot be empty.',
              true
            );
            if (!res.valid) return res;
            if (res.type !== 'String') {
              return { valid: false, nodeId: node.id, error: isTh ? 'ชื่อไฟล์ต้องเป็นชนิดข้อความ (String) เช่น "data.txt"' : 'Filename must be a String (e.g. "data.txt").' };
            }
            break;
          }
        }
      }
      return { valid: true };
    };

    return validateList(rootNodes);
  }

  cleanupFrameVars(frame) {
    if (!frame || !frame.declaredVars || frame.declaredVars.length === 0) return;
    for (const vName of frame.declaredVars) {
      delete this.variables[vName];
    }
    frame.declaredVars = [];
    this._notifyVariableUpdate(null, null);
  }

  start(autoRun = true) {
    this.reset();
    this.variables = {};
    this.stepCount = 0;
    this.turtle = this.createInitialTurtleState();
    this.onTurtleUpdate(this.turtle);
    this.onClearConsole();

    // Run full pre-run static validation + static type checking
    const validation = this.validateProgram();
    if (!validation.valid) {
      this.handleError(validation.error, validation.nodeId);
      return;
    }

    // Ensure Main view is active at start of execution
    this.onFunctionSwitch('main');

    this.stack = [
      {
        nodes: this.model.program.nodes,
        index: 0,
        type: 'block',
        fnId: 'main',
        declaredVars: []
      }
    ];

    if (autoRun) {
      this.setStatus('running');
      this.runLoop();
    } else {
      this.setStatus('paused');
      this.step();
    }
  }

  runLoop() {
    if (this.status !== 'running') return;

    // Instant / Turbo mode (speed === 0): execute steps in fast synchronous batches per event-loop tick
    if (this.speed === 0) {
      this._inBatch = true;
      let executed = 0;

      while (executed < this.batchSize && this.status === 'running') {
        const hasMore = this.executeOneStep();
        executed++;

        if (this.status === 'error') return; // Keep the error node highlighted

        if (!hasMore || this.status === 'finished') {
          this.currentNodeId = null;
          this._flushBatchUi(null);
          if (this.status === 'running') {
            this.setStatus('finished');
          }
          this.onNodeHighlight(null);
          return;
        }

        if (this.status !== 'running') {
          // Stopped for input, error, or pause
          this._flushBatchUi(this.currentNodeId);
          return;
        }

        const nextNode = this.getCurrentNode();
        if (nextNode && this.breakpoints.has(nextNode.id)) {
          this.currentNodeId = nextNode.id;
          this._flushBatchUi(nextNode.id);
          this.setStatus('paused');
          return;
        }
      }

      // Yield to browser between batches so UI stays responsive and Stop/Pause works immediately
      const highlightTarget = this.status === 'finished' ? null : this.currentNodeId;
      this._flushBatchUi(highlightTarget);
      if (this.status === 'running') {
        this.timer = setTimeout(() => {
          this.runLoop();
        }, 0);
      }
      return;
    }

    const hasMore = this.executeOneStep();
    if (this.status === 'error') return; // Keep the error node highlighted
    if (!hasMore || this.status === 'finished') {
      this.currentNodeId = null;
      if (this.status === 'running') {
        this.setStatus('finished');
      }
      this.onNodeHighlight(null);
      return;
    }

    if (this.status === 'running') {
      const nextNode = this.getCurrentNode();
      if (nextNode && this.breakpoints.has(nextNode.id)) {
        this.currentNodeId = nextNode.id;
        this.onNodeHighlight(nextNode.id);
        this.setStatus('paused');
        return;
      }

      this.timer = setTimeout(() => {
        this.runLoop();
      }, this.speed);
    }
  }

  step() {
    if (this.status === 'idle' || this.status === 'finished' || this.status === 'error') {
      this.start(false);
      return;
    }
    if (this.status === 'waiting_input') return;

    this.setStatus('paused');
    const hasMore = this.executeOneStep();
    if (this.status === 'error') return; // Keep the error node highlighted
    if (!hasMore || this.status === 'finished') {
      this.currentNodeId = null;
      if (this.status !== 'finished') {
        this.setStatus('finished');
      }
      this.onNodeHighlight(null);
    }
  }

  pause() {
    if (this.status === 'running') {
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      this.setStatus('paused');
    }
  }

  resume() {
    if (this.status === 'paused') {
      this.setStatus('running');
      this.runLoop();
    }
  }

  getCurrentNode() {
    if (this.stack.length === 0) return null;
    const top = this.stack[this.stack.length - 1];
    if (top.index < top.nodes.length) return top.nodes[top.index];
    return null;
  }

  evaluateCondition(condStr) {
    const isTh = i18n.currentLang === 'th';
    const result = this.evaluator.evaluate(condStr);
    if (typeof result !== 'boolean') {
      throw new Error(isTh
        ? `เงื่อนไขต้องให้ผลลัพธ์เป็นค่าความจริง (จริง/เท็จ) เท่านั้น เช่น x > 0 (ได้รับ '${result}')`
        : `Condition must evaluate to a Boolean (true/false), e.g. x > 0 (got '${result}').`);
    }
    return result;
  }

  executeOneStep() {
    if (this.stack.length === 0) return false;

    this.stepCount++;
    if (this.stepCount > this.maxSteps) {
      const isTh = i18n.currentLang === 'th';
      this.handleError(isTh
        ? 'หยุดการทำงานอัตโนมัติ: จำนวนขั้นตอนเกินขีดจำกัด (100,000 ขั้นตอน) อาจเกิดการวนซ้ำไม่รู้จบ'
        : 'Execution stopped: Exceeded maximum step limit (100,000 steps). Potential infinite loop.');
      return false;
    }

    const frame = this.stack[this.stack.length - 1];

    // Check if current frame finished
    if (frame.index >= frame.nodes.length) {
      if (frame.type === 'call') {
        // Return from subroutine: restore caller scope & active canvas
        this.stack.pop();
        this.callDepth = Math.max(0, this.callDepth - 1);
        this.variables = frame.savedVars;
        this._notifyVariableUpdate(null, null);
        this.onFunctionSwitch(frame.callerFnId || 'main');
        return this.executeOneStep();
      } else if (frame.type === 'while') {
        try {
          this.cleanupFrameVars(frame);
          const cond = this.evaluateCondition(frame.loopNode.data.condition);
          if (cond) {
            frame.index = 0;
            return true;
          } else {
            this.stack.pop();
            return this.executeOneStep();
          }
        } catch (err) {
          this.handleError(err.message, frame.loopNode.id);
          return false;
        }
      } else if (frame.type === 'for') {
        try {
          this.cleanupFrameVars(frame);
          const ctx = frame.forCtx;
          const varObj = this.getVariable(ctx.variable);
          const currentVal = varObj.value;
          const rawNext = ctx.direction === 'inc' ? currentVal + ctx.step : currentVal - ctx.step;
          const nextVal = ctx.isReal ? Number(rawNext.toPrecision(12)) : rawNext;
          this.setVariable(ctx.variable, nextVal, false);

          const eps = ctx.isReal ? 1e-9 : 0;
          const keepGoing = ctx.direction === 'inc' ? nextVal <= ctx.end + eps : nextVal >= ctx.end - eps;
          if (keepGoing) {
            frame.index = 0;
            return true;
          } else {
            this.stack.pop();
            return this.executeOneStep();
          }
        } catch (err) {
          this.handleError(err.message, frame.loopNode.id);
          return false;
        }
      } else if (frame.type === 'do') {
        try {
          const cond = this.evaluateCondition(frame.loopNode.data.condition);
          this.cleanupFrameVars(frame);
          if (cond) {
            frame.index = 0;
            return true;
          } else {
            this.stack.pop();
            return this.executeOneStep();
          }
        } catch (err) {
          this.handleError(err.message, frame.loopNode.id);
          return false;
        }
      } else {
        if (this.stack.length > 1) {
          this.cleanupFrameVars(frame);
        }
        this.stack.pop();
        return this.executeOneStep();
      }
    }

    const node = frame.nodes[frame.index];
    this.currentNodeId = node.id;
    this._notifyNodeHighlight(node.id);

    try {
      this.executeNode(node, frame);
      return true;
    } catch (err) {
      this.handleError(err.message, node.id);
      return false;
    }
  }

  executeNode(node, frame) {
    const isTh = i18n.currentLang === 'th';

    switch (node.type) {
      case 'start':
        frame.index++;
        break;

      case 'end':
        if (frame.type === 'call') {
          // Finish subroutine and return to caller on next step
          frame.index = frame.nodes.length;
        } else {
          this.stack = [];
          this.currentNodeId = null;
          if (this._inBatch) {
            this._flushBatchUi(null);
          } else {
            this.onNodeHighlight(null);
          }
          this.setStatus('finished');
        }
        break;

      case 'declare': {
        const { name, varType, isArray, arraySize } = node.data;
        const dec = validateDeclareNames(name);
        if (!dec.valid) throw new Error(dec.error);

        let sizeVal = null;
        if (isArray) {
          const evalSize = this.evaluator.evaluate(arraySize || '10');
          if (typeof evalSize !== 'number' || !Number.isFinite(evalSize)) {
            throw new Error(isTh ? 'ขนาดของอาร์เรย์ต้องเป็นตัวเลขเท่านั้น' : 'Array size must be a number.');
          }
          sizeVal = Math.floor(evalSize);
          if (sizeVal <= 0) {
            throw new Error(isTh
              ? `ขนาดของอาร์เรย์ต้องมากกว่า 0 (ได้รับค่า ${sizeVal})`
              : `Array size must be greater than 0, got ${sizeVal}`);
          }
        }

        for (const varName of dec.names) {
          if (this.getVariable(varName)) {
            throw new Error(isTh
              ? `ตัวแปร '${varName}' ถูกประกาศไว้แล้ว`
              : `Variable '${varName}' is already declared.`);
          }

          if (isArray) {
            const defaultVal = varType === 'Integer' || varType === 'Real' ? 0 : (varType === 'Boolean' ? false : '');
            this.variables[varName] = {
              name: varName,
              type: varType,
              value: null,
              isArray: true,
              arrayData: new Array(sizeVal).fill(defaultVal),
              lastModified: Date.now()
            };
          } else {
            this.variables[varName] = {
              name: varName,
              type: varType,
              value: undefined,
              isArray: false,
              arrayData: null,
              lastModified: Date.now()
            };
          }
          if (frame && Array.isArray(frame.declaredVars)) {
            frame.declaredVars.push(varName);
          }
          this._notifyVariableUpdate(varName, this.variables[varName]);
        }

        frame.index++;
        break;
      }

      case 'assign': {
        const { variable, expression } = node.data;
        const target = validateTargetVariable(variable, true);
        if (!target.valid) throw new Error(target.error);

        const val = this.evaluator.evaluate(expression);
        if (target.isArray) {
          const idx = this.evaluator.evaluate(target.indexExpr);
          this.setArrayElement(target.baseName, idx, val, false);
        } else {
          this.setVariable(target.baseName, val, false);
        }

        frame.index++;
        break;
      }

      case 'output': {
        const { expression, newline } = node.data;
        if (expression === undefined || expression === null || String(expression).trim() === '') {
          throw new Error(isTh
            ? 'คำสั่งแสดงผลยังไม่ได้ระบุค่าหรือข้อความที่ต้องการแสดง'
            : 'Output statement requires an expression, variable, or quoted string ("...").');
        }
        const res = this.evaluator.evaluate(expression);
        const outVal = typeof res === 'boolean'
          ? (res ? (isTh ? 'จริง' : 'true') : (isTh ? 'เท็จ' : 'false'))
          : String(res);
        this._notifyOutput(outVal, newline !== false);
        frame.index++;
        break;
      }

      case 'input': {
        const { variable, prompt } = node.data;
        const target = validateTargetVariable(variable, true);
        if (!target.valid) throw new Error(target.error);

        const existing = this.getVariable(target.baseName);
        if (!existing) {
          throw new Error(isTh ? `ยังไม่ได้ประกาศตัวแปร '${target.baseName}'` : `Variable '${target.baseName}' is not declared.`);
        }

        let arrayIdx = null;
        if (target.isArray) {
          if (!existing.isArray) throw new Error(isTh ? `ตัวแปร '${existing.name}' ไม่ใช่ชนิดอาร์เรย์` : `'${existing.name}' is not an array.`);
          const idxEval = this.evaluator.evaluate(target.indexExpr);
          if (typeof idxEval !== 'number' || !Number.isFinite(idxEval)) {
            throw new Error(isTh ? 'ดัชนีอาร์เรย์ต้องเป็นตัวเลขเท่านั้น' : 'Array index must be a number.');
          }
          arrayIdx = Math.floor(idxEval);
          if (arrayIdx < 0 || arrayIdx >= existing.arrayData.length) {
            throw new Error(isTh
              ? `ดัชนีอาร์เรย์เกินขอบเขต: ดัชนี ${arrayIdx} จากขนาด ${existing.arrayData.length}`
              : `Array index out of bounds: index ${arrayIdx}, size ${existing.arrayData.length}`);
          }
        } else if (existing.isArray) {
          throw new Error(isTh
            ? `ไม่สามารถรับค่ารวมเข้าสู่อาร์เรย์ '${existing.name}' โดยไม่ระบุดัชนีได้ (เช่น ${existing.name}[i])`
            : `Cannot read input directly into array '${existing.name}' without an index.`);
        }

        const displayTarget = target.isArray ? `${existing.name}[${arrayIdx}]` : existing.name;
        const localizedType = i18n.typeLabel(existing.type);
        const promptText = prompt
          ? prompt
          : (isTh
            ? `กรุณาป้อนค่าสำหรับ '${displayTarget}' (${localizedType}):`
            : `Please enter value for '${displayTarget}' (${localizedType}):`);

        const prevStatus = this.status;
        if (this._inBatch) {
          this._flushBatchUi(node.id);
        }
        this.setStatus('waiting_input');

        this.onInputRequest(displayTarget, promptText, (inputStr) => {
          try {
            if (target.isArray) {
              this.setArrayElement(existing.name, arrayIdx, inputStr, true);
            } else {
              this.setVariable(existing.name, inputStr, true);
            }
            frame.index++;
            if (this.status === 'waiting_input') {
              if (prevStatus === 'paused') this.setStatus('paused');
              else {
                this.setStatus('running');
                this.runLoop();
              }
            }
          } catch (e) {
            this.handleError(e.message, node.id);
          }
        }, existing.type);
        break;
      }

      case 'if': {
        const { condition, trueBranch, falseBranch } = node.data;
        const condResult = this.evaluateCondition(condition);
        frame.index++;

        const branchToRun = condResult ? trueBranch : falseBranch;
        if (branchToRun && branchToRun.length > 0) {
          this.stack.push({ nodes: branchToRun, index: 0, type: 'block', fnId: frame.fnId, declaredVars: [] });
        }
        break;
      }

      case 'while': {
        const { condition, body } = node.data;
        const condResult = this.evaluateCondition(condition);
        frame.index++;

        if (condResult && body && body.length > 0) {
          this.stack.push({ nodes: body, index: 0, type: 'while', fnId: frame.fnId, loopNode: node, declaredVars: [] });
        }
        break;
      }

      case 'for': {
        const { variable, start, end, step, direction, body } = node.data;
        const idCheck = validateIdentifier(variable);
        if (!idCheck.valid) throw new Error(idCheck.error);

        const existingVar = this.getVariable(idCheck.name);
        if (!existingVar) {
          throw new Error(isTh ? `ยังไม่ได้ประกาศตัวแปรนับรอบ '${idCheck.name}'` : `For loop variable '${idCheck.name}' is not declared.`);
        }
        const isReal = existingVar.type === 'Real';

        const startEval = this.evaluator.evaluate(start);
        const endEval = this.evaluator.evaluate(end);
        const stepEval = this.evaluator.evaluate(step || '1');
        if (typeof startEval !== 'number' || typeof endEval !== 'number' || typeof stepEval !== 'number') {
          throw new Error(isTh ? 'ค่าเริ่มต้น ค่าสิ้นสุด และขนาดก้าวของคำสั่งวนซ้ำต้องเป็นตัวเลขเท่านั้น' : 'For loop start, end, and step values must be numeric.');
        }

        const startVal = isReal ? startEval : Math.trunc(startEval);
        const endVal = isReal ? endEval : Math.trunc(endEval);
        const stepVal = isReal ? stepEval : Math.trunc(stepEval);
        if (stepVal <= 0) {
          throw new Error(isTh ? 'ขนาดก้าว (Step) ของการวนซ้ำต้องมากกว่า 0' : 'For loop step must be greater than 0.');
        }
        const dir = direction || (startVal <= endVal ? 'inc' : 'dec');

        this.setVariable(idCheck.name, startVal, false);
        frame.index++;

        const eps = isReal ? 1e-9 : 0;
        const keepGoing = dir === 'inc' ? startVal <= endVal + eps : startVal >= endVal - eps;
        if (keepGoing && body && body.length > 0) {
          this.stack.push({
            nodes: body,
            index: 0,
            type: 'for',
            fnId: frame.fnId,
            loopNode: node,
            declaredVars: [],
            forCtx: { variable: idCheck.name, end: endVal, step: stepVal, direction: dir, isReal }
          });
        }
        break;
      }

      case 'do': {
        const { body } = node.data;
        frame.index++;
        this.stack.push({ nodes: body || [], index: 0, type: 'do', fnId: frame.fnId, loopNode: node, declaredVars: [] });
        break;
      }

      // --- REAL SUBROUTINE / FUNCTION CALL ---
      case 'call': {
        const parsed = Simulator.parseCallExpression(node.data.expression);
        if (!parsed.valid) throw new Error(parsed.error);

        const targetFn = this.model.findFunctionByName(parsed.fnName);
        if (!targetFn) {
          throw new Error(isTh ? `ไม่พบฟังก์ชัน '${parsed.fnName}()'` : `Function '${parsed.fnName}()' is not defined.`);
        }
        if (this.callDepth >= this.maxCallDepth) {
          throw new Error(isTh
            ? `เรียกฟังก์ชันซ้อนลึกเกินขีดจำกัด (${this.maxCallDepth} ชั้น) อาจเกิดการเรียกซ้ำไม่รู้จบ`
            : `Maximum call stack depth (${this.maxCallDepth}) exceeded. Possible infinite recursion.`);
        }

        const params = targetFn.params || [];
        if (parsed.argExprs.length !== params.length) {
          throw new Error(isTh
            ? `ฟังก์ชัน '${targetFn.name}()' ต้องการพารามิเตอร์ ${params.length} ค่า แต่ได้รับ ${parsed.argExprs.length} ค่า`
            : `Function '${targetFn.name}()' expects ${params.length} argument(s), got ${parsed.argExprs.length}.`);
        }

        // Evaluate arguments in caller's scope BEFORE switching scope
        const evaluatedArgs = parsed.argExprs.map((argExpr, idx) => {
          const val = this.evaluator.evaluate(argExpr);
          return Evaluator.castToType(val, params[idx].varType, false);
        });

        // Advance caller frame past the Call node
        frame.index++;

        // Push new lexical scope for the callee
        const savedVars = this.variables;
        const callerFnId = frame.fnId || 'main';
        const calleeVars = {};
        for (let i = 0; i < params.length; i++) {
          calleeVars[params[i].name] = {
            name: params[i].name,
            type: params[i].varType,
            value: evaluatedArgs[i],
            isArray: false,
            arrayData: null,
            lastModified: Date.now()
          };
        }

        this.variables = calleeVars;
        this.callDepth++;
        this._notifyVariableUpdate(null, null);
        this.onFunctionSwitch(targetFn.id);

        this.stack.push({
          nodes: targetFn.nodes,
          index: 0,
          type: 'call',
          fnId: targetFn.id,
          savedVars,
          callerFnId,
          declaredVars: []
        });
        break;
      }

      // --- REAL TURTLE GRAPHICS ENGINE ---
      case 'forward': {
        const dist = this.evaluator.evaluate(node.data.expression || '100');
        if (typeof dist !== 'number' || !Number.isFinite(dist)) {
          throw new Error(isTh ? 'ระยะทางเดินหน้าของเต่าต้องเป็นตัวเลขเท่านั้น' : 'Turtle forward distance must be numeric.');
        }
        const rad = (this.turtle.angle * Math.PI) / 180;
        const nx = this.turtle.x + dist * Math.cos(rad);
        const ny = this.turtle.y + dist * Math.sin(rad);
        if (this.turtle.penDown) {
          this.turtle.segments.push({
            x1: this.turtle.x,
            y1: this.turtle.y,
            x2: nx,
            y2: ny,
            color: this.turtle.color
          });
        }
        this.turtle.x = nx;
        this.turtle.y = ny;
        this._notifyTurtleUpdate();
        frame.index++;
        break;
      }

      case 'turn': {
        const deg = this.evaluator.evaluate(node.data.expression || '90');
        if (typeof deg !== 'number' || !Number.isFinite(deg)) {
          throw new Error(isTh ? 'มุมหมุนของเต่าต้องเป็นตัวเลขเท่านั้น' : 'Turtle turn angle must be numeric.');
        }
        if (node.data.direction === 'left') this.turtle.angle -= deg;
        else this.turtle.angle += deg;
        this._notifyTurtleUpdate();
        frame.index++;
        break;
      }

      case 'clear': {
        this.turtle.segments = [];
        this._notifyTurtleUpdate();
        frame.index++;
        break;
      }

      case 'home': {
        this.turtle.x = 0;
        this.turtle.y = 0;
        this.turtle.angle = -90;
        this._notifyTurtleUpdate();
        frame.index++;
        break;
      }

      case 'pen': {
        this.turtle.penDown = node.data.mode !== 'up';
        this._notifyTurtleUpdate();
        frame.index++;
        break;
      }

      // --- REAL VIRTUAL FILE I/O ENGINE ---
      case 'open': {
        const fname = this.evaluator.evaluate(node.data.filename || '"data.txt"');
        if (typeof fname !== 'string' || !fname.trim()) {
          throw new Error(isTh ? 'ชื่อไฟล์ต้องเป็นข้อความที่ไม่ว่างเปล่า' : 'Filename must be a non-empty string.');
        }
        const cleanName = fname.trim();
        const mode = node.data.mode === 'write' ? 'write' : 'read';

        if (mode === 'read') {
          if (!this.virtualFiles.has(cleanName)) {
            throw new Error(isTh
              ? `ไม่พบไฟล์ '${cleanName}' สำหรับการอ่าน (ต้องเขียนไฟล์ก่อนหรือสร้างไฟล์ในแท็บไฟล์จำลอง)`
              : `File '${cleanName}' not found for reading. Write it first or create it in Virtual Files.`);
          }
          this.openFiles.set(cleanName, { mode: 'read', cursor: 0 });
        } else {
          this.virtualFiles.set(cleanName, []);
          this.openFiles.set(cleanName, { mode: 'write', cursor: 0 });
        }
        this.activeFileName = cleanName;
        this._notifyFilesUpdate();
        frame.index++;
        break;
      }

      case 'write': {
        const targetFile = this.activeFileName;
        const handle = targetFile ? this.openFiles.get(targetFile) : null;
        if (!handle || handle.mode !== 'write') {
          throw new Error(isTh
            ? 'ยังไม่ได้เปิดไฟล์ในโหมดเขียน (กรุณาใช้คำสั่ง "เปิด" โหมดเขียนทับไฟล์ก่อน)'
            : 'No file is currently open in Write mode. Open a file for writing first.');
        }
        const val = this.evaluator.evaluate(node.data.expression);
        const lines = this.virtualFiles.get(targetFile) || [];
        lines.push(String(val));
        this.virtualFiles.set(targetFile, lines);
        this._notifyFilesUpdate();
        frame.index++;
        break;
      }

      case 'read': {
        const targetFile = this.activeFileName;
        const handle = targetFile ? this.openFiles.get(targetFile) : null;
        if (!handle || handle.mode !== 'read') {
          throw new Error(isTh
            ? 'ยังไม่ได้เปิดไฟล์ในโหมดอ่าน (กรุณาใช้คำสั่ง "เปิด" โหมดอ่านไฟล์ก่อน)'
            : 'No file is currently open in Read mode. Open a file for reading first.');
        }
        const lines = this.virtualFiles.get(targetFile) || [];
        if (handle.cursor >= lines.length) {
          throw new Error(isTh
            ? `อ่านข้อมูลถึงท้ายไฟล์ '${targetFile}' แล้ว (EOF)`
            : `Reached end of file '${targetFile}' (EOF).`);
        }
        const lineText = lines[handle.cursor++];
        const target = validateTargetVariable(node.data.variable, true);
        if (!target.valid) throw new Error(target.error);
        if (target.isArray) {
          const idx = this.evaluator.evaluate(target.indexExpr);
          this.setArrayElement(target.baseName, idx, lineText, true);
        } else {
          this.setVariable(target.baseName, lineText, true);
        }
        frame.index++;
        break;
      }

      case 'close': {
        const fname = this.evaluator.evaluate(node.data.filename || '"data.txt"');
        const cleanName = String(fname || '').trim();
        if (!this.openFiles.has(cleanName)) {
          throw new Error(isTh
            ? `ไม่สามารถปิดไฟล์ '${cleanName}' ได้ เนื่องจากยังไม่ได้เปิดใช้งาน`
            : `Cannot close file '${cleanName}': file is not currently open.`);
        }
        this.openFiles.delete(cleanName);
        if (this.activeFileName === cleanName) {
          const remaining = Array.from(this.openFiles.keys());
          this.activeFileName = remaining.length ? remaining[remaining.length - 1] : null;
        }
        this._notifyFilesUpdate();
        frame.index++;
        break;
      }

      case 'comment':
        frame.index++;
        break;

      default:
        frame.index++;
        break;
    }
  }

  handleError(msg, nodeId) {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const errNodeId = nodeId || this.currentNodeId;
    this.currentNodeId = errNodeId;
    this._flushBatchUi(errNodeId);
    this.setStatus('error');
    this.onError(msg, errNodeId);
  }
}
