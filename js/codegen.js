/**
 * AST-Driven Multi-Language Source Code Generator
 * Generates both plain text (`generate`) and nodeId-mapped, color-coded line objects (`generateLines`)
 * for: Python, Pseudocode (TH/EN), C++, C#, Java, PHP, and JavaScript.
 * Supports: Variables, Arrays, Expressions, Control Flow, Loops, Subroutines (Functions),
 * Turtle Graphics, and File I/O using a real AST Visitor (zero regex expression hacking).
 */

import { i18n } from './i18n.js';
import { Evaluator } from './evaluator.js';

export class CodeGenerator {
  static _parseVarNames(name) {
    return String(name || '')
      .split(',')
      .map(n => n.trim())
      .filter(Boolean);
  }

  static _collectVarTypes(nodes, params = [], map = {}) {
    for (const p of params || []) {
      const entry = { name: p.name, varType: p.varType || 'Integer', isArray: false };
      map[p.name] = entry;
      map[p.name.toLowerCase()] = entry;
    }
    for (const node of nodes || []) {
      if (node.type === 'declare') {
        const names = this._parseVarNames(node.data.name);
        for (const n of names) {
          const entry = { name: n, varType: node.data.varType || 'Integer', isArray: !!node.data.isArray };
          map[n] = entry;
          map[n.toLowerCase()] = entry;
        }
      } else if (node.type === 'if') {
        this._collectVarTypes(node.data.trueBranch, [], map);
        this._collectVarTypes(node.data.falseBranch, [], map);
      } else if (node.type === 'while' || node.type === 'for' || node.type === 'do') {
        this._collectVarTypes(node.data.body, [], map);
      }
    }
    return map;
  }

  static _lookupVarType(varTypes, targetVar) {
    const baseVar = String(targetVar || '').trim().replace(/\[.*\]$/, '');
    return varTypes[baseVar] || varTypes[baseVar.toLowerCase()] || null;
  }

  static _treeHasNodeType(nodes, typesSet) {
    for (const node of nodes || []) {
      if (typesSet.has(node.type)) return true;
      if (node.type === 'if') {
        if (this._treeHasNodeType(node.data.trueBranch, typesSet) || this._treeHasNodeType(node.data.falseBranch, typesSet)) return true;
      } else if (node.type === 'while' || node.type === 'for' || node.type === 'do') {
        if (this._treeHasNodeType(node.data.body, typesSet)) return true;
      }
    }
    return false;
  }

  static _allProgramNodes(program) {
    const list = [...(program.nodes || [])];
    for (const fn of program.functions || []) {
      list.push(...(fn.nodes || []));
    }
    return list;
  }

  static _line(text, kind = null, nodeId = null) {
    return { text, kind, nodeId };
  }

  static _escapeStr(s) {
    return '"' + String(s)
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\n/g, '\\n')
      .replace(/\t/g, '\\t')
      .replace(/\r/g, '\\r') + '"';
  }

  // Transform a Call expression like `showSquare(x ^ 2, k)` through AST visitor for every argument
  static _emitCallExpr(rawExpr, lang, varTypes = {}) {
    const s = String(rawExpr || 'func()').trim();
    const match = s.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*\((.*)\)$/);
    if (!match) return s;
    const fnName = match[1];
    const argsRaw = match[2].trim();
    if (!argsRaw) return `${fnName}()`;

    const args = [];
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
        args.push(this._emitExpr(cur.trim(), lang, varTypes));
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) args.push(this._emitExpr(cur.trim(), lang, varTypes));
    return `${fnName}(${args.join(', ')})`;
  }

  // Safely parse expression into AST (returns null if incomplete while user is editing)
  static _tryParse(expr) {
    if (!expr || !String(expr).trim()) return null;
    try {
      return Evaluator.parseAST(String(expr).trim()).ast;
    } catch {
      return null;
    }
  }

  // Flatten top-level '&' concatenation tree into an array of AST parts
  static _flattenConcatAST(ast) {
    if (!ast) return [];
    if (ast.kind === 'BinaryOp' && ast.op === '&') {
      return [...this._flattenConcatAST(ast.left), ...this._flattenConcatAST(ast.right)];
    }
    return [ast];
  }

  static _isStringAST(ast, varTypes) {
    if (!ast) return false;
    if (ast.kind === 'StringLiteral') return true;
    if (ast.kind === 'BinaryOp' && ast.op === '&') return true;
    if (ast.kind === 'Group') return this._isStringAST(ast.expr, varTypes);
    if (ast.kind === 'Identifier') {
      const info = this._lookupVarType(varTypes, ast.name);
      return info ? info.varType === 'String' : false;
    }
    if (ast.kind === 'CallExpr') {
      return ['tostring', 'str', 'tochar', 'char'].includes(ast.lowerName);
    }
    return false;
  }

  // =========================================================================
  // AST VISITOR: Converts parsed AST into idiomatic target-language expression
  // =========================================================================
  static _emitExpr(exprStr, lang, varTypes = {}) {
    if (!exprStr || !String(exprStr).trim()) return '""';
    const ast = this._tryParse(exprStr);
    if (!ast) return String(exprStr).trim();
    return this._visitAST(ast, lang, varTypes);
  }

  static _visitAST(node, lang, varTypes = {}) {
    switch (node.kind) {
      case 'NumberLiteral':
        return node.raw ?? String(node.value);

      case 'StringLiteral':
        return this._escapeStr(node.value);

      case 'BooleanLiteral':
        if (lang === 'python') return node.value ? 'True' : 'False';
        return node.value ? 'true' : 'false';

      case 'Identifier':
        if (lang === 'php') return `$${node.name}`;
        return node.name;

      case 'Group':
        return `(${this._visitAST(node.expr, lang, varTypes)})`;

      case 'IndexAccess': {
        const target = this._visitAST(node.target, lang, varTypes);
        const index = this._visitAST(node.index, lang, varTypes);
        return `${target}[${index}]`;
      }

      case 'UnaryOp': {
        const operand = this._visitAST(node.operand, lang, varTypes);
        if (node.op === '!') {
          return lang === 'python' ? `not ${operand}` : `!${operand}`;
        }
        return `${node.op}${operand}`;
      }

      case 'BinaryOp': {
        const { op } = node;
        // String concatenation '&'
        if (op === '&') {
          if (lang === 'python') {
            const parts = this._flattenConcatAST(node).map(p => {
              const code = this._visitAST(p, lang, varTypes);
              return this._isStringAST(p, varTypes) ? code : `str(${code})`;
            });
            return parts.join(' + ');
          }
          if (lang === 'php') {
            return `${this._visitAST(node.left, lang, varTypes)} . ${this._visitAST(node.right, lang, varTypes)}`;
          }
          if (lang === 'cpp') {
            const parts = this._flattenConcatAST(node).map(p => {
              const code = this._visitAST(p, lang, varTypes);
              return this._isStringAST(p, varTypes) ? code : `to_string(${code})`;
            });
            return parts.join(' + ');
          }
          return `${this._visitAST(node.left, lang, varTypes)} + ${this._visitAST(node.right, lang, varTypes)}`;
        }

        // Power operator '^'
        if (op === '^') {
          const l = this._visitAST(node.left, lang, varTypes);
          const r = this._visitAST(node.right, lang, varTypes);
          if (lang === 'python' || lang === 'javascript' || lang === 'php') return `${l} ** ${r}`;
          if (lang === 'cpp') return `pow(${l}, ${r})`;
          if (lang === 'java') return `Math.pow(${l}, ${r})`;
          if (lang === 'csharp') return `Math.Pow(${l}, ${r})`;
        }

        // Logical operators
        if (op === '&&') {
          const l = this._visitAST(node.left, lang, varTypes);
          const r = this._visitAST(node.right, lang, varTypes);
          return lang === 'python' ? `${l} and ${r}` : `${l} && ${r}`;
        }
        if (op === '||') {
          const l = this._visitAST(node.left, lang, varTypes);
          const r = this._visitAST(node.right, lang, varTypes);
          return lang === 'python' ? `${l} or ${r}` : `${l} || ${r}`;
        }

        // Equality / Relational / Arithmetic
        const l = this._visitAST(node.left, lang, varTypes);
        const r = this._visitAST(node.right, lang, varTypes);
        return `${l} ${op} ${r}`;
      }

      case 'CallExpr':
        return this._emitBuiltinCall(node, lang, varTypes);

      default:
        return '';
    }
  }

  static _emitBuiltinCall(node, lang, varTypes) {
    const fn = node.lowerName;
    const args = node.args.map(a => this._visitAST(a, lang, varTypes));

    if (lang === 'python') {
      if (fn === 'abs') return `abs(${args[0]})`;
      if (fn === 'min' || fn === 'max' || fn === 'round') return `${fn}(${args.join(', ')})`;
      if (fn === 'len' || fn === 'length') return `len(${args[0]})`;
      if (fn === 'tointeger' || fn === 'int') return `int(${args[0]})`;
      if (fn === 'toreal' || fn === 'float') return `float(${args[0]})`;
      if (fn === 'tostring' || fn === 'str') return `str(${args[0]})`;
      if (fn === 'tochar') return `chr(${args[0]})`;
      if (fn === 'tocode') return `ord(${args[0]}[0])`;
      if (fn === 'char') return `${args[0]}[${args[1]}]`;
      if (fn === 'random') return args.length === 0 ? 'random.random()' : `random.randrange(${args[0]})`;
      if (fn === 'ln') return `math.log(${args[0]})`;
      if (fn === 'arcsin') return `math.asin(${args[0]})`;
      if (fn === 'arccos') return `math.acos(${args[0]})`;
      if (fn === 'arctan') return `math.atan(${args[0]})`;
      return `math.${fn}(${args.join(', ')})`;
    }

    if (lang === 'javascript') {
      if (fn === 'len' || fn === 'length') return `${args[0]}.length`;
      if (fn === 'tointeger' || fn === 'int') return `parseInt(${args[0]}, 10)`;
      if (fn === 'toreal' || fn === 'float') return `parseFloat(${args[0]})`;
      if (fn === 'tostring' || fn === 'str') return `String(${args[0]})`;
      if (fn === 'tochar') return `String.fromCharCode(${args[0]})`;
      if (fn === 'tocode') return `${args[0]}.charCodeAt(0)`;
      if (fn === 'char') return `${args[0]}[${args[1]}]`;
      if (fn === 'random') return args.length === 0 ? 'Math.random()' : `Math.floor(Math.random() * (${args[0]}))`;
      if (fn === 'ln') return `Math.log(${args[0]})`;
      if (fn === 'arcsin') return `Math.asin(${args[0]})`;
      if (fn === 'arccos') return `Math.acos(${args[0]})`;
      if (fn === 'arctan') return `Math.atan(${args[0]})`;
      return `Math.${fn}(${args.join(', ')})`;
    }

    if (lang === 'cpp') {
      if (fn === 'len' || fn === 'length') return `(int)${args[0]}.length()`;
      if (fn === 'tointeger' || fn === 'int') return `stoi(${args[0]})`;
      if (fn === 'toreal' || fn === 'float') return `stod(${args[0]})`;
      if (fn === 'tostring' || fn === 'str') return `to_string(${args[0]})`;
      if (fn === 'tochar') return `string(1, (char)${args[0]})`;
      if (fn === 'tocode') return `(int)${args[0]}[0]`;
      if (fn === 'char') return `string(1, ${args[0]}[${args[1]}])`;
      if (fn === 'random') return args.length === 0 ? '((double)rand() / RAND_MAX)' : `(rand() % (${args[0]}))`;
      if (fn === 'ln') return `log(${args[0]})`;
      if (fn === 'arcsin') return `asin(${args[0]})`;
      if (fn === 'arccos') return `acos(${args[0]})`;
      if (fn === 'arctan') return `atan(${args[0]})`;
      return `${fn}(${args.join(', ')})`;
    }

    if (lang === 'java') {
      if (fn === 'len' || fn === 'length') return `${args[0]}.length()`;
      if (fn === 'tointeger' || fn === 'int') return `Integer.parseInt(${args[0]})`;
      if (fn === 'toreal' || fn === 'float') return `Double.parseDouble(${args[0]})`;
      if (fn === 'tostring' || fn === 'str') return `String.valueOf(${args[0]})`;
      if (fn === 'tochar') return `String.valueOf((char)${args[0]})`;
      if (fn === 'tocode') return `(int)${args[0]}.charAt(0)`;
      if (fn === 'char') return `String.valueOf(${args[0]}.charAt(${args[1]}))`;
      if (fn === 'random') return args.length === 0 ? 'random.nextDouble()' : `random.nextInt(${args[0]})`;
      if (fn === 'ln') return `Math.log(${args[0]})`;
      if (fn === 'arcsin') return `Math.asin(${args[0]})`;
      if (fn === 'arccos') return `Math.acos(${args[0]})`;
      if (fn === 'arctan') return `Math.atan(${args[0]})`;
      return `Math.${fn}(${args.join(', ')})`;
    }

    if (lang === 'csharp') {
      const cap = fn.charAt(0).toUpperCase() + fn.slice(1);
      if (fn === 'len' || fn === 'length') return `${args[0]}.Length`;
      if (fn === 'tointeger' || fn === 'int') return `Convert.ToInt32(${args[0]})`;
      if (fn === 'toreal' || fn === 'float') return `Convert.ToDouble(${args[0]})`;
      if (fn === 'tostring' || fn === 'str') return `${args[0]}.ToString()`;
      if (fn === 'tochar') return `((char)${args[0]}).ToString()`;
      if (fn === 'tocode') return `(int)${args[0]}[0]`;
      if (fn === 'char') return `${args[0]}[${args[1]}].ToString()`;
      if (fn === 'random') return args.length === 0 ? 'random.NextDouble()' : `random.Next(${args[0]})`;
      if (fn === 'ln') return `Math.Log(${args[0]})`;
      if (fn === 'arcsin' || fn === 'asin') return `Math.Asin(${args[0]})`;
      if (fn === 'arccos' || fn === 'acos') return `Math.Acos(${args[0]})`;
      if (fn === 'arctan' || fn === 'atan') return `Math.Atan(${args[0]})`;
      if (fn === 'ceil') return `Math.Ceiling(${args[0]})`;
      return `Math.${cap}(${args.join(', ')})`;
    }

    if (lang === 'php') {
      if (fn === 'len' || fn === 'length') return `strlen(${args[0]})`;
      if (fn === 'tointeger' || fn === 'int') return `(int)(${args[0]})`;
      if (fn === 'toreal' || fn === 'float') return `(float)(${args[0]})`;
      if (fn === 'tostring' || fn === 'str') return `(string)(${args[0]})`;
      if (fn === 'tochar') return `chr(${args[0]})`;
      if (fn === 'tocode') return `ord(${args[0]})`;
      if (fn === 'char') return `${args[0]}[${args[1]}]`;
      if (fn === 'random') return args.length === 0 ? '(mt_rand() / mt_getrandmax())' : `rand(0, (${args[0]}) - 1)`;
      if (fn === 'ln') return `log(${args[0]})`;
      if (fn === 'arcsin') return `asin(${args[0]})`;
      if (fn === 'arccos') return `acos(${args[0]})`;
      if (fn === 'arctan') return `atan(${args[0]})`;
      return `${fn}(${args.join(', ')})`;
    }

    return `${node.callee}(${args.join(', ')})`;
  }

  static generate(program, language = 'python') {
    return this.generateLines(program, language).map(l => l.text).join('\n');
  }

  static generateLines(program, language = 'python') {
    switch (language.toLowerCase()) {
      case 'python': return this.toPythonLines(program);
      case 'javascript':
      case 'js': return this.toJavaScriptLines(program);
      case 'cpp':
      case 'c++': return this.toCppLines(program);
      case 'java': return this.toJavaLines(program);
      case 'csharp':
      case 'c#':
      case 'cs': return this.toCSharpLines(program);
      case 'php': return this.toPhpLines(program);
      case 'pseudocode':
      case 'pseudo':
      default: return this.toPseudocodeLines(program);
    }
  }

  // =========================================================================
  // 1. PYTHON
  // =========================================================================
  static toPythonLines(program) {
    const allNodes = this._allProgramNodes(program);
    const usesTurtle = this._treeHasNodeType(allNodes, new Set(['forward', 'turn', 'clear', 'home', 'pen']));

    const fnLines = [];
    for (const fn of program.functions || []) {
      const fnVarTypes = this._collectVarTypes(fn.nodes, fn.params);
      const paramList = (fn.params || []).map(p => p.name).join(', ');
      fnLines.push(this._line(`def ${fn.name}(${paramList}):`, 'main'));
      const body = this._nodesToPython(fn.nodes, 1, fnVarTypes);
      if (body.length === 0) fnLines.push(this._line('    pass', null));
      else fnLines.push(...body);
      fnLines.push(this._line('', null));
    }

    const mainVarTypes = this._collectVarTypes(program.nodes);
    const mainBody = this._nodesToPython(program.nodes, 0, mainVarTypes);
    const combined = [...fnLines, ...(mainBody.length ? mainBody : [this._line('pass', null)])];

    const joined = combined.map(l => l.text).join('\n');
    const prefix = [];
    if (/\bmath\./.test(joined)) prefix.push(this._line('import math', null));
    if (/\brandom\./.test(joined)) prefix.push(this._line('import random', null));
    if (usesTurtle) prefix.push(this._line('import turtle', null));
    if (prefix.length > 0) prefix.push(this._line('', null));
    return [...prefix, ...combined];
  }

  static _outputExprToPythonArgs(expr, varTypes) {
    const ast = this._tryParse(expr);
    if (!ast) return expr ? expr.trim() : '';
    const parts = this._flattenConcatAST(ast);
    if (parts.length <= 1) return this._visitAST(ast, 'python', varTypes);
    return parts.map(p => {
      if (p.kind === 'StringLiteral') return this._escapeStr(p.value.trim());
      return this._visitAST(p, 'python', varTypes);
    }).join(', ');
  }

  static _nodesToPython(nodes, indentLevel, varTypes) {
    const pad = '    '.repeat(indentLevel);
    const lines = [];

    for (const node of nodes || []) {
      if (node.type === 'start' || node.type === 'end') continue;

      if (node.type === 'comment') {
        lines.push(this._line(`${pad}# ${node.data.text}`, 'comment', node.id));
      } else if (node.type === 'declare') {
        const { name, varType, isArray, arraySize } = node.data;
        if (isArray) {
          const defaultVal = varType === 'Integer' || varType === 'Real' ? '0' : (varType === 'Boolean' ? 'False' : '""');
          for (const vName of this._parseVarNames(name)) {
            lines.push(this._line(`${pad}${vName} = [${defaultVal}] * (${this._emitExpr(arraySize || '10', 'python', varTypes)})`, 'declare', node.id));
          }
        }
      } else if (node.type === 'assign') {
        lines.push(this._line(`${pad}${node.data.variable.trim()} = ${this._emitExpr(node.data.expression, 'python', varTypes)}`, 'assign', node.id));
      } else if (node.type === 'input') {
        const target = (node.data.variable || '').trim();
        const info = this._lookupVarType(varTypes, target);
        let inputExpr = 'input()';
        if (info) {
          if (info.varType === 'Integer') inputExpr = 'int(input())';
          else if (info.varType === 'Real') inputExpr = 'float(input())';
          else if (info.varType === 'Boolean') inputExpr = 'input().lower() == "true"';
        }
        lines.push(this._line(`${pad}${target} = ${inputExpr}`, 'input', node.id));
      } else if (node.type === 'output') {
        const printArgs = this._outputExprToPythonArgs(node.data.expression, varTypes);
        if (node.data.newline === false) {
          lines.push(this._line(`${pad}print(${printArgs}, end="", flush=True)`, 'output', node.id));
        } else {
          lines.push(this._line(`${pad}print(${printArgs})`, 'output', node.id));
        }
      } else if (node.type === 'if') {
        lines.push(this._line(`${pad}if ${this._emitExpr(node.data.condition, 'python', varTypes)}:`, 'if', node.id));
        const trueLines = this._nodesToPython(node.data.trueBranch || [], indentLevel + 1, varTypes);
        if (trueLines.length === 0) lines.push(this._line(`${pad}    pass`, 'if', node.id));
        else lines.push(...trueLines);
        if (node.data.falseBranch && node.data.falseBranch.length > 0) {
          lines.push(this._line(`${pad}else:`, 'if', node.id));
          lines.push(...this._nodesToPython(node.data.falseBranch, indentLevel + 1, varTypes));
        }
      } else if (node.type === 'while') {
        lines.push(this._line(`${pad}while ${this._emitExpr(node.data.condition, 'python', varTypes)}:`, 'loop', node.id));
        const bodyLines = this._nodesToPython(node.data.body || [], indentLevel + 1, varTypes);
        if (bodyLines.length === 0) lines.push(this._line(`${pad}    pass`, 'loop', node.id));
        else lines.push(...bodyLines);
      } else if (node.type === 'for') {
        const { variable, start, end, step, direction } = node.data;
        const s = this._emitExpr(start, 'python', varTypes);
        const e = this._emitExpr(end, 'python', varTypes);
        const st = step ? this._emitExpr(step, 'python', varTypes) : '1';
        const isIntEnd = /^-?\d+$/.test(e.trim());
        let rangeExpr;
        if (direction === 'dec') {
          const stopExpr = isIntEnd ? String(parseInt(e.trim(), 10) - 1) : `${e} - 1`;
          rangeExpr = `range(${s}, ${stopExpr}, -${st})`;
        } else {
          const stopExpr = isIntEnd ? String(parseInt(e.trim(), 10) + 1) : `${e} + 1`;
          rangeExpr = st === '1'
            ? (s === '0' ? `range(${stopExpr})` : `range(${s}, ${stopExpr})`)
            : `range(${s}, ${stopExpr}, ${st})`;
        }
        lines.push(this._line(`${pad}for ${variable} in ${rangeExpr}:`, 'loop', node.id));
        const bodyLines = this._nodesToPython(node.data.body || [], indentLevel + 1, varTypes);
        if (bodyLines.length === 0) lines.push(this._line(`${pad}    pass`, 'loop', node.id));
        else lines.push(...bodyLines);
      } else if (node.type === 'do') {
        lines.push(this._line(`${pad}while True:`, 'loop', node.id));
        const bodyLines = this._nodesToPython(node.data.body || [], indentLevel + 1, varTypes);
        if (bodyLines.length === 0) lines.push(this._line(`${pad}    pass`, 'loop', node.id));
        else lines.push(...bodyLines);
        lines.push(this._line(`${pad}    if not (${this._emitExpr(node.data.condition, 'python', varTypes)}): break`, 'loop', node.id));
      } else if (node.type === 'call') {
        lines.push(this._line(`${pad}${this._emitCallExpr(node.data.expression, 'python', varTypes)}`, 'call', node.id));
      } else if (node.type === 'forward') {
        lines.push(this._line(`${pad}turtle.forward(${this._emitExpr(node.data.expression || '100', 'python', varTypes)})`, 'output', node.id));
      } else if (node.type === 'turn') {
        const fn = node.data.direction === 'left' ? 'left' : 'right';
        lines.push(this._line(`${pad}turtle.${fn}(${this._emitExpr(node.data.expression || '90', 'python', varTypes)})`, 'assign', node.id));
      } else if (node.type === 'clear') {
        lines.push(this._line(`${pad}turtle.clear()`, 'output', node.id));
      } else if (node.type === 'home') {
        lines.push(this._line(`${pad}turtle.home()`, 'assign', node.id));
      } else if (node.type === 'pen') {
        lines.push(this._line(`${pad}turtle.${node.data.mode === 'up' ? 'penup' : 'pendown'}()`, 'assign', node.id));
      } else if (node.type === 'open') {
        const m = node.data.mode === 'write' ? '"w"' : '"r"';
        lines.push(this._line(`${pad}file = open(${this._emitExpr(node.data.filename || '"data.txt"', 'python', varTypes)}, ${m}, encoding="utf-8")`, 'assign', node.id));
      } else if (node.type === 'close') {
        lines.push(this._line(`${pad}file.close()`, 'assign', node.id));
      } else if (node.type === 'read') {
        lines.push(this._line(`${pad}${node.data.variable.trim()} = file.readline().rstrip("\\n")`, 'input', node.id));
      } else if (node.type === 'write') {
        lines.push(this._line(`${pad}file.write(str(${this._emitExpr(node.data.expression || '""', 'python', varTypes)}) + "\\n")`, 'output', node.id));
      }
    }
    return lines;
  }

  // =========================================================================
  // 2. PSEUDOCODE (TH & EN)
  // =========================================================================
  static toPseudocodeLines(program) {
    const isTh = i18n.currentLang === 'th';
    const lines = [];
    lines.push(this._line(isTh ? 'ฟังก์ชัน หลัก' : 'Function Main', 'main'));

    const nodes = (program.nodes || []).filter(n => n.type !== 'start' && n.type !== 'end');
    let prevWasDeclare = false;
    for (const node of nodes) {
      if (prevWasDeclare && node.type !== 'declare') lines.push(this._line('', null));
      lines.push(...this._nodesToPseudo([node], 1, isTh));
      prevWasDeclare = node.type === 'declare';
    }
    lines.push(this._line(isTh ? 'จบ' : 'End', 'main'));

    for (const fn of program.functions || []) {
      const pList = (fn.params || []).map(p => `${p.varType} ${p.name}`).join(', ');
      lines.push(this._line('', null));
      lines.push(this._line(`${isTh ? 'ฟังก์ชัน' : 'Function'} ${fn.name}(${pList})`, 'main'));
      lines.push(...this._nodesToPseudo(fn.nodes || [], 1, isTh));
      lines.push(this._line(isTh ? 'จบ' : 'End', 'main'));
    }
    return lines;
  }

  static _nodesToPseudo(nodes, indentLevel, isTh) {
    const pad = '    '.repeat(indentLevel);
    const lines = [];

    for (const node of nodes || []) {
      if (node.type === 'start' || node.type === 'end') continue;

      if (node.type === 'comment') {
        lines.push(this._line(`${pad}... ${node.data.text}`, 'comment', node.id));
      } else if (node.type === 'declare') {
        const names = this._parseVarNames(node.data.name).join(', ');
        if (isTh) {
          const arrText = node.data.isArray ? ` อาร์เรย์ [${node.data.arraySize || 10}]` : '';
          lines.push(this._line(`${pad}ประกาศ ${i18n.typeLabel(node.data.varType)} ${names}${arrText}`, 'declare', node.id));
        } else {
          const arrText = node.data.isArray ? ` Array [${node.data.arraySize || 10}]` : '';
          lines.push(this._line(`${pad}Declare ${node.data.varType}${arrText} ${names}`, 'declare', node.id));
        }
      } else if (node.type === 'assign') {
        lines.push(this._line(`${pad}${isTh ? 'กำหนด' : 'Assign'} ${node.data.variable.trim()} = ${node.data.expression}`, 'assign', node.id));
      } else if (node.type === 'input') {
        lines.push(this._line(`${pad}${isTh ? 'ข้อมูลเข้า' : 'Input'} ${node.data.variable.trim()}`, 'input', node.id));
      } else if (node.type === 'output') {
        lines.push(this._line(`${pad}${isTh ? 'ข้อมูลออก' : 'Output'} ${node.data.expression || '""'}`, 'output', node.id));
      } else if (node.type === 'if') {
        lines.push(this._line(`${pad}${isTh ? 'ถ้า' : 'If'} ${node.data.condition}`, 'if', node.id));
        lines.push(...this._nodesToPseudo(node.data.trueBranch || [], indentLevel + 1, isTh));
        if (node.data.falseBranch && node.data.falseBranch.length > 0) {
          lines.push(this._line(`${pad}${isTh ? 'อื่น' : 'Else'}`, 'if', node.id));
          lines.push(...this._nodesToPseudo(node.data.falseBranch, indentLevel + 1, isTh));
        }
        lines.push(this._line(`${pad}${isTh ? 'จบ' : 'End'}`, 'if', node.id));
      } else if (node.type === 'while') {
        lines.push(this._line(`${pad}${isTh ? 'ระหว่าง' : 'While'} ${node.data.condition}`, 'loop', node.id));
        lines.push(...this._nodesToPseudo(node.data.body || [], indentLevel + 1, isTh));
        lines.push(this._line(`${pad}${isTh ? 'จบ' : 'End'}`, 'loop', node.id));
      } else if (node.type === 'for') {
        const { variable, start, end, step, direction } = node.data;
        const dirWord = direction === 'dec' ? (isTh ? 'ลดลง' : 'Down To') : (isTh ? 'ถึง' : 'To');
        const stepPart = step && step !== '1' ? ` ${isTh ? 'ทีละ' : 'Step'} ${step}` : '';
        lines.push(this._line(`${pad}${isTh ? 'สำหรับ' : 'For'} ${variable} = ${start} ${dirWord} ${end}${stepPart}`, 'loop', node.id));
        lines.push(...this._nodesToPseudo(node.data.body || [], indentLevel + 1, isTh));
        lines.push(this._line(`${pad}${isTh ? 'จบ' : 'End'}`, 'loop', node.id));
      } else if (node.type === 'do') {
        lines.push(this._line(`${pad}${isTh ? 'ทำ' : 'Do'}`, 'loop', node.id));
        lines.push(...this._nodesToPseudo(node.data.body || [], indentLevel + 1, isTh));
        lines.push(this._line(`${pad}${isTh ? 'ระหว่าง' : 'Loop While'} ${node.data.condition}`, 'loop', node.id));
      } else if (node.type === 'call') {
        lines.push(this._line(`${pad}${isTh ? 'เรียก' : 'Call'} ${node.data.expression || ''}`, 'call', node.id));
      } else if (node.type === 'forward') {
        lines.push(this._line(`${pad}${isTh ? 'เต่า เดินหน้า' : 'Turtle Forward'} ${node.data.expression || '100'}`, 'output', node.id));
      } else if (node.type === 'turn') {
        const d = node.data.direction === 'left' ? (isTh ? 'ซ้าย' : 'Left') : (isTh ? 'ขวา' : 'Right');
        lines.push(this._line(`${pad}${isTh ? 'เต่า หมุน' : 'Turtle Turn'} ${d} ${node.data.expression || '90'}`, 'assign', node.id));
      } else if (node.type === 'clear') {
        lines.push(this._line(`${pad}${isTh ? 'เต่า ล้างภาพ' : 'Turtle Clear'}`, 'output', node.id));
      } else if (node.type === 'home') {
        lines.push(this._line(`${pad}${isTh ? 'เต่า กลับบ้าน' : 'Turtle Home'}`, 'assign', node.id));
      } else if (node.type === 'pen') {
        const st = node.data.mode === 'up' ? (isTh ? 'ยกปากกา' : 'Pen Up') : (isTh ? 'วางปากกา' : 'Pen Down');
        lines.push(this._line(`${pad}${isTh ? 'เต่า ' : 'Turtle '}${st}`, 'assign', node.id));
      } else if (node.type === 'open') {
        const m = node.data.mode === 'write' ? (isTh ? 'สำหรับเขียน' : 'For Write') : (isTh ? 'สำหรับอ่าน' : 'For Read');
        lines.push(this._line(`${pad}${isTh ? 'เปิดไฟล์' : 'Open'} ${node.data.filename} ${m}`, 'assign', node.id));
      } else if (node.type === 'close') {
        lines.push(this._line(`${pad}${isTh ? 'ปิดไฟล์' : 'Close'} ${node.data.filename}`, 'assign', node.id));
      } else if (node.type === 'read') {
        lines.push(this._line(`${pad}${isTh ? 'อ่านไฟล์ใส่' : 'Read'} ${node.data.variable}`, 'input', node.id));
      } else if (node.type === 'write') {
        lines.push(this._line(`${pad}${isTh ? 'เขียนไฟล์' : 'Write'} ${node.data.expression}`, 'output', node.id));
      }
    }
    return lines;
  }

  // =========================================================================
  // 3. C++
  // =========================================================================
  static _mapCppType(t) {
    if (t === 'Integer') return 'int';
    if (t === 'Real') return 'double';
    if (t === 'String') return 'string';
    if (t === 'Boolean') return 'bool';
    return 'auto';
  }

  static toCppLines(program) {
    const allNodes = this._allProgramNodes(program);
    const usesFiles = this._treeHasNodeType(allNodes, new Set(['open', 'close', 'read', 'write']));

    const mainBody = [];
    const nodes = (program.nodes || []).filter(n => n.type !== 'start' && n.type !== 'end');
    const mainVarTypes = this._collectVarTypes(program.nodes);
    let prevWasDeclare = false;
    for (const node of nodes) {
      if (prevWasDeclare && node.type !== 'declare') mainBody.push(this._line('', null));
      mainBody.push(...this._nodesToCpp([node], 1, mainVarTypes));
      prevWasDeclare = node.type === 'declare';
    }

    const fnBlocks = [];
    for (const fn of program.functions || []) {
      const fnVarTypes = this._collectVarTypes(fn.nodes, fn.params);
      const pList = (fn.params || []).map(p => `${this._mapCppType(p.varType)} ${p.name}`).join(', ');
      fnBlocks.push(this._line(`void ${fn.name}(${pList}) {`, 'main'));
      fnBlocks.push(...this._nodesToCpp(fn.nodes || [], 1, fnVarTypes));
      fnBlocks.push(this._line('}', 'main'));
      fnBlocks.push(this._line('', null));
    }

    const usesRand = [...fnBlocks, ...mainBody].some(l => /\brand\(/.test(l.text));
    const lines = [
      this._line('#include <iostream>', null),
      this._line('#include <string>', null),
      this._line('#include <cstdlib>', null),
      this._line('#include <cmath>', null)
    ];
    if (usesRand) lines.push(this._line('#include <ctime>', null));
    if (usesFiles) lines.push(this._line('#include <fstream>', null));
    lines.push(this._line('', null));
    lines.push(this._line('using namespace std;', null));
    lines.push(this._line('', null));
    lines.push(...fnBlocks);
    lines.push(this._line('int main() {', 'main'));
    if (usesRand) lines.push(this._line('    srand(time(0));', null));
    if (usesFiles) lines.push(this._line('    fstream file;', null));
    lines.push(...mainBody);
    lines.push(this._line('    return 0;', 'main'));
    lines.push(this._line('}', 'main'));
    return lines;
  }

  static _nodesToCpp(nodes, indentLevel, varTypes) {
    const pad = '    '.repeat(indentLevel);
    const lines = [];

    for (const node of nodes || []) {
      if (node.type === 'start' || node.type === 'end') continue;
      if (node.type === 'comment') {
        lines.push(this._line(`${pad}// ${node.data.text}`, 'comment', node.id));
      } else if (node.type === 'declare') {
        const { name, varType, isArray, arraySize } = node.data;
        const varNames = this._parseVarNames(name);
        const cppType = this._mapCppType(varType);
        if (isArray) {
          for (const vName of varNames) {
            lines.push(this._line(`${pad}${cppType} ${vName}[${this._emitExpr(arraySize || '10', 'cpp', varTypes)}];`, 'declare', node.id));
          }
        } else {
          lines.push(this._line(`${pad}${cppType} ${varNames.join(', ')};`, 'declare', node.id));
        }
      } else if (node.type === 'assign') {
        lines.push(this._line(`${pad}${node.data.variable.trim()} = ${this._emitExpr(node.data.expression, 'cpp', varTypes)};`, 'assign', node.id));
      } else if (node.type === 'input') {
        lines.push(this._line(`${pad}cin >> ${node.data.variable.trim()};`, 'input', node.id));
      } else if (node.type === 'output') {
        const ast = this._tryParse(node.data.expression);
        const parts = ast
          ? this._flattenConcatAST(ast).map(p => this._visitAST(p, 'cpp', varTypes))
          : [this._emitExpr(node.data.expression, 'cpp', varTypes)];
        const end = node.data.newline === false ? ';' : ' << endl;';
        lines.push(this._line(`${pad}cout << ${parts.join(' << ')}${end}`, 'output', node.id));
      } else if (node.type === 'if') {
        lines.push(this._line(`${pad}if (${this._emitExpr(node.data.condition, 'cpp', varTypes)}) {`, 'if', node.id));
        lines.push(...this._nodesToCpp(node.data.trueBranch || [], indentLevel + 1, varTypes));
        if (node.data.falseBranch && node.data.falseBranch.length > 0) {
          lines.push(this._line(`${pad}} else {`, 'if', node.id));
          lines.push(...this._nodesToCpp(node.data.falseBranch, indentLevel + 1, varTypes));
        }
        lines.push(this._line(`${pad}}`, 'if', node.id));
      } else if (node.type === 'while') {
        lines.push(this._line(`${pad}while (${this._emitExpr(node.data.condition, 'cpp', varTypes)}) {`, 'loop', node.id));
        lines.push(...this._nodesToCpp(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}}`, 'loop', node.id));
      } else if (node.type === 'for') {
        const { variable, start, end, step, direction } = node.data;
        const st = step ? this._emitExpr(step, 'cpp', varTypes) : '1';
        const op = direction === 'dec' ? '>=' : '<=';
        const inc = direction === 'dec' ? (st === '1' ? `${variable}--` : `${variable} -= ${st}`) : (st === '1' ? `${variable}++` : `${variable} += ${st}`);
        lines.push(this._line(`${pad}for (${variable} = ${this._emitExpr(start, 'cpp', varTypes)}; ${variable} ${op} ${this._emitExpr(end, 'cpp', varTypes)}; ${inc}) {`, 'loop', node.id));
        lines.push(...this._nodesToCpp(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}}`, 'loop', node.id));
      } else if (node.type === 'do') {
        lines.push(this._line(`${pad}do {`, 'loop', node.id));
        lines.push(...this._nodesToCpp(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}} while (${this._emitExpr(node.data.condition, 'cpp', varTypes)});`, 'loop', node.id));
      } else if (node.type === 'call') {
        lines.push(this._line(`${pad}${this._emitCallExpr(node.data.expression, 'cpp', varTypes)};`, 'call', node.id));
      } else if (node.type === 'open') {
        const mode = node.data.mode === 'write' ? 'ios::out' : 'ios::in';
        lines.push(this._line(`${pad}file.open(${this._emitExpr(node.data.filename, 'cpp', varTypes)}, ${mode});`, 'assign', node.id));
      } else if (node.type === 'close') {
        lines.push(this._line(`${pad}file.close();`, 'assign', node.id));
      } else if (node.type === 'read') {
        lines.push(this._line(`${pad}getline(file, ${node.data.variable.trim()});`, 'input', node.id));
      } else if (node.type === 'write') {
        lines.push(this._line(`${pad}file << ${this._emitExpr(node.data.expression, 'cpp', varTypes)} << endl;`, 'output', node.id));
      } else if (['forward', 'turn', 'clear', 'home', 'pen'].includes(node.type)) {
        lines.push(this._line(`${pad}// Turtle: ${node.type}(${node.data.expression || node.data.mode || ''})`, 'comment', node.id));
      }
    }
    return lines;
  }

  // =========================================================================
  // 4. C#
  // =========================================================================
  static _mapCSharpType(t) {
    if (t === 'Integer') return 'int';
    if (t === 'Real') return 'double';
    if (t === 'String') return 'string';
    if (t === 'Boolean') return 'bool';
    return 'object';
  }

  static toCSharpLines(program) {
    const mainVarTypes = this._collectVarTypes(program.nodes);
    const mainBody = [];
    const nodes = (program.nodes || []).filter(n => n.type !== 'start' && n.type !== 'end');
    let prevWasDeclare = false;
    for (const node of nodes) {
      if (prevWasDeclare && node.type !== 'declare') mainBody.push(this._line('', null));
      mainBody.push(...this._nodesToCSharp([node], 2, mainVarTypes));
      prevWasDeclare = node.type === 'declare';
    }

    const fnBlocks = [];
    for (const fn of program.functions || []) {
      const fnVarTypes = this._collectVarTypes(fn.nodes, fn.params);
      const pList = (fn.params || []).map(p => `${this._mapCSharpType(p.varType)} ${p.name}`).join(', ');
      fnBlocks.push(this._line('', null));
      fnBlocks.push(this._line(`    public static void ${fn.name}(${pList})`, 'main'));
      fnBlocks.push(this._line('    {', 'main'));
      fnBlocks.push(...this._nodesToCSharp(fn.nodes || [], 2, fnVarTypes));
      fnBlocks.push(this._line('    }', 'main'));
    }

    const usesRand = [...mainBody, ...fnBlocks].some(l => /\brandom\.Next/.test(l.text));
    const lines = [
      this._line('using System;', null),
      this._line('', null),
      this._line('public class Program', null),
      this._line('{', null)
    ];
    if (usesRand) {
      lines.push(this._line('    private static Random random = new Random();', null));
      lines.push(this._line('', null));
    }
    lines.push(this._line('    public static void Main(string[] args)', 'main'));
    lines.push(this._line('    {', 'main'));
    lines.push(...mainBody);
    lines.push(this._line('    }', 'main'));
    lines.push(...fnBlocks);
    lines.push(this._line('}', null));
    return lines;
  }

  static _nodesToCSharp(nodes, indentLevel, varTypes) {
    const pad = '    '.repeat(indentLevel);
    const lines = [];

    for (const node of nodes || []) {
      if (node.type === 'start' || node.type === 'end') continue;
      if (node.type === 'comment') {
        lines.push(this._line(`${pad}// ${node.data.text}`, 'comment', node.id));
      } else if (node.type === 'declare') {
        const { name, varType, isArray, arraySize } = node.data;
        const varNames = this._parseVarNames(name);
        const csType = this._mapCSharpType(varType);
        if (isArray) {
          for (const vName of varNames) {
            lines.push(this._line(`${pad}${csType}[] ${vName} = new ${csType}[${this._emitExpr(arraySize || '10', 'csharp', varTypes)}];`, 'declare', node.id));
          }
        } else {
          lines.push(this._line(`${pad}${csType} ${varNames.join(', ')};`, 'declare', node.id));
        }
      } else if (node.type === 'assign') {
        lines.push(this._line(`${pad}${node.data.variable.trim()} = ${this._emitExpr(node.data.expression, 'csharp', varTypes)};`, 'assign', node.id));
      } else if (node.type === 'input') {
        const target = (node.data.variable || '').trim();
        const info = this._lookupVarType(varTypes, target);
        let rhs = 'Console.ReadLine()';
        if (info) {
          if (info.varType === 'Integer') rhs = 'Convert.ToInt32(Console.ReadLine())';
          else if (info.varType === 'Real') rhs = 'Convert.ToDouble(Console.ReadLine())';
          else if (info.varType === 'Boolean') rhs = 'Convert.ToBoolean(Console.ReadLine())';
        }
        lines.push(this._line(`${pad}${target} = ${rhs};`, 'input', node.id));
      } else if (node.type === 'output') {
        const expr = this._emitExpr(node.data.expression, 'csharp', varTypes);
        const method = node.data.newline === false ? 'Console.Write' : 'Console.WriteLine';
        lines.push(this._line(`${pad}${method}(${expr});`, 'output', node.id));
      } else if (node.type === 'if') {
        lines.push(this._line(`${pad}if (${this._emitExpr(node.data.condition, 'csharp', varTypes)})`, 'if', node.id));
        lines.push(this._line(`${pad}{`, 'if', node.id));
        lines.push(...this._nodesToCSharp(node.data.trueBranch || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}}`, 'if', node.id));
        if (node.data.falseBranch && node.data.falseBranch.length > 0) {
          lines.push(this._line(`${pad}else`, 'if', node.id));
          lines.push(this._line(`${pad}{`, 'if', node.id));
          lines.push(...this._nodesToCSharp(node.data.falseBranch, indentLevel + 1, varTypes));
          lines.push(this._line(`${pad}}`, 'if', node.id));
        }
      } else if (node.type === 'while') {
        lines.push(this._line(`${pad}while (${this._emitExpr(node.data.condition, 'csharp', varTypes)})`, 'loop', node.id));
        lines.push(this._line(`${pad}{`, 'loop', node.id));
        lines.push(...this._nodesToCSharp(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}}`, 'loop', node.id));
      } else if (node.type === 'for') {
        const { variable, start, end, step, direction } = node.data;
        const st = step ? this._emitExpr(step, 'csharp', varTypes) : '1';
        const op = direction === 'dec' ? '>=' : '<=';
        const inc = direction === 'dec' ? (st === '1' ? `${variable}--` : `${variable} -= ${st}`) : (st === '1' ? `${variable}++` : `${variable} += ${st}`);
        lines.push(this._line(`${pad}for (${variable} = ${this._emitExpr(start, 'csharp', varTypes)}; ${variable} ${op} ${this._emitExpr(end, 'csharp', varTypes)}; ${inc})`, 'loop', node.id));
        lines.push(this._line(`${pad}{`, 'loop', node.id));
        lines.push(...this._nodesToCSharp(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}}`, 'loop', node.id));
      } else if (node.type === 'do') {
        lines.push(this._line(`${pad}do`, 'loop', node.id));
        lines.push(this._line(`${pad}{`, 'loop', node.id));
        lines.push(...this._nodesToCSharp(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}}`, 'loop', node.id));
        lines.push(this._line(`${pad}while (${this._emitExpr(node.data.condition, 'csharp', varTypes)});`, 'loop', node.id));
      } else if (node.type === 'call') {
        lines.push(this._line(`${pad}${this._emitCallExpr(node.data.expression, 'csharp', varTypes)};`, 'call', node.id));
      } else if (['forward', 'turn', 'clear', 'home', 'pen', 'open', 'close', 'read', 'write'].includes(node.type)) {
        lines.push(this._line(`${pad}// ${node.type}: ${node.data.expression || node.data.filename || node.data.variable || node.data.mode || ''}`, 'comment', node.id));
      }
    }
    return lines;
  }

  // =========================================================================
  // 5. JAVA
  // =========================================================================
  static _mapJavaType(t) {
    if (t === 'Integer') return 'int';
    if (t === 'Real') return 'double';
    if (t === 'String') return 'String';
    if (t === 'Boolean') return 'boolean';
    return 'Object';
  }

  static toJavaLines(program) {
    const mainVarTypes = this._collectVarTypes(program.nodes);
    const mainBody = [];
    const nodes = (program.nodes || []).filter(n => n.type !== 'start' && n.type !== 'end');
    let prevWasDeclare = false;
    for (const node of nodes) {
      if (prevWasDeclare && node.type !== 'declare') mainBody.push(this._line('', null));
      mainBody.push(...this._nodesToJava([node], 2, mainVarTypes));
      prevWasDeclare = node.type === 'declare';
    }

    const fnBlocks = [];
    for (const fn of program.functions || []) {
      const fnVarTypes = this._collectVarTypes(fn.nodes, fn.params);
      const pList = (fn.params || []).map(p => `${this._mapJavaType(p.varType)} ${p.name}`).join(', ');
      fnBlocks.push(this._line('', null));
      fnBlocks.push(this._line(`    public static void ${fn.name}(${pList}) {`, 'main'));
      fnBlocks.push(...this._nodesToJava(fn.nodes || [], 2, fnVarTypes));
      fnBlocks.push(this._line('    }', 'main'));
    }

    const usesRand = [...mainBody, ...fnBlocks].some(l => /\brandom\.next/.test(l.text));
    const lines = [
      this._line('import java.util.*;', null),
      this._line('import java.lang.Math;', null),
      this._line('', null),
      this._line('public class Program {', null),
      this._line('    private static Scanner input = new Scanner(System.in);', null)
    ];
    if (usesRand) lines.push(this._line('    private static Random random = new Random();', null));
    lines.push(this._line('', null));
    lines.push(this._line('    public static void main(String[] args) {', 'main'));
    lines.push(...mainBody);
    lines.push(this._line('    }', 'main'));
    lines.push(...fnBlocks);
    lines.push(this._line('}', null));
    return lines;
  }

  static _nodesToJava(nodes, indentLevel, varTypes) {
    const pad = '    '.repeat(indentLevel);
    const lines = [];

    for (const node of nodes || []) {
      if (node.type === 'start' || node.type === 'end') continue;
      if (node.type === 'comment') {
        lines.push(this._line(`${pad}// ${node.data.text}`, 'comment', node.id));
      } else if (node.type === 'declare') {
        const { name, varType, isArray, arraySize } = node.data;
        const varNames = this._parseVarNames(name);
        const jType = this._mapJavaType(varType);
        if (isArray) {
          for (const vName of varNames) {
            lines.push(this._line(`${pad}${jType}[] ${vName} = new ${jType}[${this._emitExpr(arraySize || '10', 'java', varTypes)}];`, 'declare', node.id));
          }
        } else {
          lines.push(this._line(`${pad}${jType} ${varNames.join(', ')};`, 'declare', node.id));
        }
      } else if (node.type === 'assign') {
        lines.push(this._line(`${pad}${node.data.variable.trim()} = ${this._emitExpr(node.data.expression, 'java', varTypes)};`, 'assign', node.id));
      } else if (node.type === 'input') {
        const target = (node.data.variable || '').trim();
        const info = this._lookupVarType(varTypes, target);
        let rhs = 'input.nextLine()';
        if (info) {
          if (info.varType === 'Integer') rhs = 'Integer.parseInt(input.nextLine())';
          else if (info.varType === 'Real') rhs = 'Double.parseDouble(input.nextLine())';
          else if (info.varType === 'Boolean') rhs = 'Boolean.parseBoolean(input.nextLine())';
        }
        lines.push(this._line(`${pad}${target} = ${rhs};`, 'input', node.id));
      } else if (node.type === 'output') {
        const expr = this._emitExpr(node.data.expression, 'java', varTypes);
        const method = node.data.newline === false ? 'System.out.print' : 'System.out.println';
        lines.push(this._line(`${pad}${method}(${expr});`, 'output', node.id));
      } else if (node.type === 'if') {
        lines.push(this._line(`${pad}if (${this._emitExpr(node.data.condition, 'java', varTypes)}) {`, 'if', node.id));
        lines.push(...this._nodesToJava(node.data.trueBranch || [], indentLevel + 1, varTypes));
        if (node.data.falseBranch && node.data.falseBranch.length > 0) {
          lines.push(this._line(`${pad}} else {`, 'if', node.id));
          lines.push(...this._nodesToJava(node.data.falseBranch, indentLevel + 1, varTypes));
        }
        lines.push(this._line(`${pad}}`, 'if', node.id));
      } else if (node.type === 'while') {
        lines.push(this._line(`${pad}while (${this._emitExpr(node.data.condition, 'java', varTypes)}) {`, 'loop', node.id));
        lines.push(...this._nodesToJava(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}}`, 'loop', node.id));
      } else if (node.type === 'for') {
        const { variable, start, end, step, direction } = node.data;
        const st = step ? this._emitExpr(step, 'java', varTypes) : '1';
        const op = direction === 'dec' ? '>=' : '<=';
        const inc = direction === 'dec' ? (st === '1' ? `${variable}--` : `${variable} -= ${st}`) : (st === '1' ? `${variable}++` : `${variable} += ${st}`);
        lines.push(this._line(`${pad}for (${variable} = ${this._emitExpr(start, 'java', varTypes)}; ${variable} ${op} ${this._emitExpr(end, 'java', varTypes)}; ${inc}) {`, 'loop', node.id));
        lines.push(...this._nodesToJava(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}}`, 'loop', node.id));
      } else if (node.type === 'do') {
        lines.push(this._line(`${pad}do {`, 'loop', node.id));
        lines.push(...this._nodesToJava(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}} while (${this._emitExpr(node.data.condition, 'java', varTypes)});`, 'loop', node.id));
      } else if (node.type === 'call') {
        lines.push(this._line(`${pad}${this._emitCallExpr(node.data.expression, 'java', varTypes)};`, 'call', node.id));
      } else if (['forward', 'turn', 'clear', 'home', 'pen', 'open', 'close', 'read', 'write'].includes(node.type)) {
        lines.push(this._line(`${pad}// ${node.type}: ${node.data.expression || node.data.filename || node.data.variable || node.data.mode || ''}`, 'comment', node.id));
      }
    }
    return lines;
  }

  // =========================================================================
  // 6. PHP (Pure AST-Driven — zero regex identifier bugs!)
  // =========================================================================
  static _phpVarRef(ref, varTypes) {
    if (!ref) return '$x';
    const ast = this._tryParse(ref);
    if (ast) return this._visitAST(ast, 'php', varTypes);
    return `$${ref.trim()}`;
  }

  static toPhpLines(program) {
    const mainVarTypes = this._collectVarTypes(program.nodes);
    const fnLines = [];
    for (const fn of program.functions || []) {
      const fnVarTypes = this._collectVarTypes(fn.nodes, fn.params);
      const pList = (fn.params || []).map(p => `$${p.name}`).join(', ');
      fnLines.push(this._line(`function ${fn.name}(${pList}) {`, 'main'));
      fnLines.push(...this._nodesToPhp(fn.nodes || [], 1, fnVarTypes));
      fnLines.push(this._line('}', 'main'));
      fnLines.push(this._line('', null));
    }

    const bodyLines = this._nodesToPhp(program.nodes, 0, mainVarTypes);
    const usesInput = [...fnLines, ...bodyLines].some(l => l.text.includes('input()'));

    const lines = [this._line('<?php', null)];
    if (usesInput) {
      lines.push(this._line('', null));
      lines.push(this._line('function input() {', null));
      lines.push(this._line('    return trim(fgets(STDIN));', null));
      lines.push(this._line('}', null));
    }
    if (fnLines.length) {
      lines.push(this._line('', null));
      lines.push(...fnLines);
    }
    lines.push(...bodyLines);
    lines.push(this._line('?>', null));
    return lines;
  }

  static _nodesToPhp(nodes, indentLevel, varTypes) {
    const pad = '    '.repeat(indentLevel);
    const lines = [];

    for (const node of nodes || []) {
      if (node.type === 'start' || node.type === 'end') continue;
      if (node.type === 'comment') {
        lines.push(this._line(`${pad}// ${node.data.text}`, 'comment', node.id));
      } else if (node.type === 'declare') {
        if (node.data.isArray) {
          for (const vName of this._parseVarNames(node.data.name)) {
            lines.push(this._line(`${pad}$${vName} = array();`, 'declare', node.id));
          }
        }
      } else if (node.type === 'assign') {
        const target = this._phpVarRef(node.data.variable.trim(), varTypes);
        lines.push(this._line(`${pad}${target} = ${this._emitExpr(node.data.expression, 'php', varTypes)};`, 'assign', node.id));
      } else if (node.type === 'input') {
        const target = this._phpVarRef(node.data.variable.trim(), varTypes);
        lines.push(this._line(`${pad}${target} = input();`, 'input', node.id));
      } else if (node.type === 'output') {
        const expr = this._emitExpr(node.data.expression, 'php', varTypes);
        const end = node.data.newline === false ? ';' : ' . PHP_EOL;';
        lines.push(this._line(`${pad}echo ${expr}${end}`, 'output', node.id));
      } else if (node.type === 'if') {
        lines.push(this._line(`${pad}if (${this._emitExpr(node.data.condition, 'php', varTypes)}) {`, 'if', node.id));
        lines.push(...this._nodesToPhp(node.data.trueBranch || [], indentLevel + 1, varTypes));
        if (node.data.falseBranch && node.data.falseBranch.length > 0) {
          lines.push(this._line(`${pad}} else {`, 'if', node.id));
          lines.push(...this._nodesToPhp(node.data.falseBranch, indentLevel + 1, varTypes));
        }
        lines.push(this._line(`${pad}}`, 'if', node.id));
      } else if (node.type === 'while') {
        lines.push(this._line(`${pad}while (${this._emitExpr(node.data.condition, 'php', varTypes)}) {`, 'loop', node.id));
        lines.push(...this._nodesToPhp(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}}`, 'loop', node.id));
      } else if (node.type === 'for') {
        const { variable, start, end, step, direction } = node.data;
        const st = step ? this._emitExpr(step, 'php', varTypes) : '1';
        const op = direction === 'dec' ? '>=' : '<=';
        const inc = direction === 'dec' ? (st === '1' ? `$${variable}--` : `$${variable} -= ${st}`) : (st === '1' ? `$${variable}++` : `$${variable} += ${st}`);
        lines.push(this._line(`${pad}for ($${variable} = ${this._emitExpr(start, 'php', varTypes)}; $${variable} ${op} ${this._emitExpr(end, 'php', varTypes)}; ${inc}) {`, 'loop', node.id));
        lines.push(...this._nodesToPhp(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}}`, 'loop', node.id));
      } else if (node.type === 'do') {
        lines.push(this._line(`${pad}do {`, 'loop', node.id));
        lines.push(...this._nodesToPhp(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}} while (${this._emitExpr(node.data.condition, 'php', varTypes)});`, 'loop', node.id));
      } else if (node.type === 'call') {
        lines.push(this._line(`${pad}${this._emitCallExpr(node.data.expression, 'php', varTypes)};`, 'call', node.id));
      } else if (node.type === 'open') {
        const m = node.data.mode === 'write' ? '"w"' : '"r"';
        lines.push(this._line(`${pad}$file = fopen(${this._emitExpr(node.data.filename, 'php', varTypes)}, ${m});`, 'assign', node.id));
      } else if (node.type === 'close') {
        lines.push(this._line(`${pad}fclose($file);`, 'assign', node.id));
      } else if (node.type === 'read') {
        const target = this._phpVarRef(node.data.variable.trim(), varTypes);
        lines.push(this._line(`${pad}${target} = trim(fgets($file));`, 'input', node.id));
      } else if (node.type === 'write') {
        lines.push(this._line(`${pad}fwrite($file, ${this._emitExpr(node.data.expression, 'php', varTypes)} . PHP_EOL);`, 'output', node.id));
      } else if (['forward', 'turn', 'clear', 'home', 'pen'].includes(node.type)) {
        lines.push(this._line(`${pad}// Turtle: ${node.type}(${node.data.expression || node.data.mode || ''})`, 'comment', node.id));
      }
    }
    return lines;
  }

  // =========================================================================
  // 7. JAVASCRIPT
  // =========================================================================
  static toJavaScriptLines(program) {
    const mainVarTypes = this._collectVarTypes(program.nodes);
    const lines = [];

    for (const fn of program.functions || []) {
      const fnVarTypes = this._collectVarTypes(fn.nodes, fn.params);
      const pList = (fn.params || []).map(p => p.name).join(', ');
      lines.push(this._line(`function ${fn.name}(${pList}) {`, 'main'));
      lines.push(...this._nodesToJS(fn.nodes || [], 1, fnVarTypes));
      lines.push(this._line('}', 'main'));
      lines.push(this._line('', null));
    }

    lines.push(this._line('function main() {', 'main'));
    const nodes = (program.nodes || []).filter(n => n.type !== 'start' && n.type !== 'end');
    let prevWasDeclare = false;
    for (const node of nodes) {
      if (prevWasDeclare && node.type !== 'declare') lines.push(this._line('', null));
      lines.push(...this._nodesToJS([node], 1, mainVarTypes));
      prevWasDeclare = node.type === 'declare';
    }
    lines.push(this._line('}', 'main'));
    return lines;
  }

  static _nodesToJS(nodes, indentLevel, varTypes) {
    const pad = '    '.repeat(indentLevel);
    const lines = [];

    for (const node of nodes || []) {
      if (node.type === 'start' || node.type === 'end') continue;
      if (node.type === 'comment') {
        lines.push(this._line(`${pad}// ${node.data.text}`, 'comment', node.id));
      } else if (node.type === 'declare') {
        const { name, isArray, arraySize } = node.data;
        const varNames = this._parseVarNames(name);
        if (isArray) {
          for (const vName of varNames) {
            lines.push(this._line(`${pad}let ${vName} = new Array(${this._emitExpr(arraySize || '10', 'javascript', varTypes)});`, 'declare', node.id));
          }
        } else {
          lines.push(this._line(`${pad}let ${varNames.join(', ')};`, 'declare', node.id));
        }
      } else if (node.type === 'assign') {
        lines.push(this._line(`${pad}${node.data.variable.trim()} = ${this._emitExpr(node.data.expression, 'javascript', varTypes)};`, 'assign', node.id));
      } else if (node.type === 'input') {
        const target = (node.data.variable || '').trim();
        const info = this._lookupVarType(varTypes, target);
        let rhs = 'prompt()';
        if (info) {
          if (info.varType === 'Integer' || info.varType === 'Real') rhs = 'Number(prompt())';
          else if (info.varType === 'Boolean') rhs = 'prompt().toLowerCase() === "true"';
        }
        lines.push(this._line(`${pad}${target} = ${rhs};`, 'input', node.id));
      } else if (node.type === 'output') {
        lines.push(this._line(`${pad}console.log(${this._emitExpr(node.data.expression, 'javascript', varTypes)});`, 'output', node.id));
      } else if (node.type === 'if') {
        lines.push(this._line(`${pad}if (${this._emitExpr(node.data.condition, 'javascript', varTypes)}) {`, 'if', node.id));
        lines.push(...this._nodesToJS(node.data.trueBranch || [], indentLevel + 1, varTypes));
        if (node.data.falseBranch && node.data.falseBranch.length > 0) {
          lines.push(this._line(`${pad}} else {`, 'if', node.id));
          lines.push(...this._nodesToJS(node.data.falseBranch, indentLevel + 1, varTypes));
        }
        lines.push(this._line(`${pad}}`, 'if', node.id));
      } else if (node.type === 'while') {
        lines.push(this._line(`${pad}while (${this._emitExpr(node.data.condition, 'javascript', varTypes)}) {`, 'loop', node.id));
        lines.push(...this._nodesToJS(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}}`, 'loop', node.id));
      } else if (node.type === 'for') {
        const { variable, start, end, step, direction } = node.data;
        const st = step ? this._emitExpr(step, 'javascript', varTypes) : '1';
        const op = direction === 'dec' ? '>=' : '<=';
        const inc = direction === 'dec' ? (st === '1' ? `${variable}--` : `${variable} -= ${st}`) : (st === '1' ? `${variable}++` : `${variable} += ${st}`);
        lines.push(this._line(`${pad}for (${variable} = ${this._emitExpr(start, 'javascript', varTypes)}; ${variable} ${op} ${this._emitExpr(end, 'javascript', varTypes)}; ${inc}) {`, 'loop', node.id));
        lines.push(...this._nodesToJS(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}}`, 'loop', node.id));
      } else if (node.type === 'do') {
        lines.push(this._line(`${pad}do {`, 'loop', node.id));
        lines.push(...this._nodesToJS(node.data.body || [], indentLevel + 1, varTypes));
        lines.push(this._line(`${pad}} while (${this._emitExpr(node.data.condition, 'javascript', varTypes)});`, 'loop', node.id));
      } else if (node.type === 'call') {
        lines.push(this._line(`${pad}${this._emitCallExpr(node.data.expression, 'javascript', varTypes)};`, 'call', node.id));
      } else if (['forward', 'turn', 'clear', 'home', 'pen', 'open', 'close', 'read', 'write'].includes(node.type)) {
        lines.push(this._line(`${pad}// ${node.type}: ${node.data.expression || node.data.filename || node.data.variable || node.data.mode || ''}`, 'comment', node.id));
      }
    }
    return lines;
  }
}
