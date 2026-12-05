/**
 * Strict Flowchart Identifier, Keyword, and Structure Validator
 * Enforces standard computer science & flowchart naming/syntax rules.
 */

import { i18n } from './i18n.js';

// Standard reserved keywords & built-in identifiers that cannot be used as variable names
export const RESERVED_KEYWORDS = new Set([
  // Flowchart / logical / arithmetic keywords
  'and', 'or', 'not', 'mod', 'div', 'true', 'false',
  // Control flow
  'if', 'then', 'else', 'elif', 'elseif', 'while', 'for', 'do', 'to', 'step',
  'switch', 'case', 'default', 'break', 'continue', 'return',
  // Data types
  'integer', 'int', 'real', 'float', 'double', 'string', 'str', 'boolean', 'bool', 'char', 'void',
  // Flowchart statements & program structure
  'declare', 'assign', 'input', 'output', 'call', 'main', 'start', 'stop', 'end',
  'function', 'def', 'class', 'var', 'let', 'const', 'null', 'none', 'undefined',
  'import', 'export', 'from', 'new', 'in', 'is', 'print', 'read', 'write', 'open', 'close',
  // Built-in functions
  'abs', 'sqrt', 'sin', 'cos', 'tan', 'arcsin', 'arccos', 'arctan', 'asin', 'acos', 'atan',
  'log', 'ln', 'log10', 'exp', 'min', 'max', 'floor', 'ceil', 'round',
  'len', 'length', 'random', 'tointeger', 'toreal', 'tostring', 'tochar', 'tocode'
]);

// Supported built-in functions with expected [minArgs, maxArgs]
export const BUILTIN_FUNCTIONS = {
  abs: [1, 1],
  sqrt: [1, 1],
  sin: [1, 1],
  cos: [1, 1],
  tan: [1, 1],
  arcsin: [1, 1],
  asin: [1, 1],
  arccos: [1, 1],
  acos: [1, 1],
  arctan: [1, 1],
  atan: [1, 1],
  log: [1, 1],
  ln: [1, 1],
  log10: [1, 1],
  exp: [1, 1],
  min: [2, 2],
  max: [2, 2],
  floor: [1, 1],
  ceil: [1, 1],
  round: [1, 1],
  len: [1, 1],
  length: [1, 1],
  random: [0, 1],
  tointeger: [1, 1],
  int: [1, 1],
  toreal: [1, 1],
  float: [1, 1],
  tostring: [1, 1],
  str: [1, 1],
  tochar: [1, 1],
  tocode: [1, 1],
  char: [2, 2]
};

/**
 * Validate a single variable identifier against strict CS rules:
 * - Must not be empty
 * - Must NOT contain Thai or non-ASCII characters
 * - Must NOT start with a digit
 * - Must match /^[a-zA-Z_][a-zA-Z0-9_]*$/
 * - Must NOT be a reserved keyword or built-in function name
 */
export function validateIdentifier(rawName) {
  const isTh = i18n.currentLang === 'th';
  const name = String(rawName ?? '').trim();

  if (!name) {
    return {
      valid: false,
      error: isTh
        ? 'กรุณาระบุชื่อตัวแปร'
        : 'Variable name cannot be empty.'
    };
  }

  if (/[\u0E00-\u0E7F]/.test(name) || /[^\x00-\x7F]/.test(name)) {
    return {
      valid: false,
      error: isTh
        ? `ชื่อตัวแปร '${name}' ไม่ถูกต้อง: ห้ามใช้ภาษาไทยหรืออักขระที่ไม่ใช่ภาษาอังกฤษ ต้องใช้ A-Z, a-z, 0-9 หรือ _ เท่านั้น`
        : `Invalid variable name '${name}': Non-English characters are not allowed. Use only A-Z, a-z, 0-9, or _.`
    };
  }

  if (/^\d/.test(name)) {
    return {
      valid: false,
      error: isTh
        ? `ชื่อตัวแปร '${name}' ไม่ถูกต้อง: ห้ามขึ้นต้นด้วยตัวเลข`
        : `Invalid variable name '${name}': Variable names cannot start with a digit.`
    };
  }

  if (/\s/.test(name)) {
    return {
      valid: false,
      error: isTh
        ? `ชื่อตัวแปร '${name}' ไม่ถูกต้อง: ห้ามมีช่องว่างในชื่อตัวแปร`
        : `Invalid variable name '${name}': Variable names cannot contain spaces.`
    };
  }

  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    return {
      valid: false,
      error: isTh
        ? `ชื่อตัวแปร '${name}' ไม่ถูกต้อง: ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ (A-Z, a-z), ตัวเลข (0-9) และขีดล่าง (_) เท่านั้น`
        : `Invalid variable name '${name}': Use only ASCII letters (A-Z, a-z), digits (0-9), and underscore (_).`
    };
  }

  if (RESERVED_KEYWORDS.has(name.toLowerCase())) {
    return {
      valid: false,
      error: isTh
        ? `ไม่สามารถใช้ '${name}' เป็นชื่อตัวแปรได้ เนื่องจากเป็นคำสงวนหรือชื่อฟังก์ชันมาตรฐาน`
        : `'${name}' is a reserved keyword or built-in function name and cannot be used as a variable name.`
    };
  }

  return { valid: true, name };
}

/**
 * Validate comma-separated list of variable names in a Declare statement.
 */
export function validateDeclareNames(rawStr) {
  const isTh = i18n.currentLang === 'th';
  const trimmed = String(rawStr ?? '').trim();

  if (!trimmed) {
    return {
      valid: false,
      names: [],
      error: isTh
        ? 'กรุณาระบุชื่อตัวแปรอย่างน้อย 1 ตัวในการประกาศ'
        : 'Declare requires at least one variable name.'
    };
  }

  const parts = trimmed.split(',');
  const names = [];
  const seenLower = new Set();

  for (const part of parts) {
    const clean = part.trim();
    if (!clean) {
      return {
        valid: false,
        names: [],
        error: isTh
          ? 'พบเครื่องหมายจุลภาค (,) เกินหรือชื่อตัวแปรว่างเปล่า'
          : 'Empty variable name or trailing comma found.'
      };
    }

    const check = validateIdentifier(clean);
    if (!check.valid) {
      return { valid: false, names: [], error: check.error };
    }

    const lower = check.name.toLowerCase();
    if (seenLower.has(lower)) {
      return {
        valid: false,
        names: [],
        error: isTh
          ? `ชื่อตัวแปร '${check.name}' ซ้ำกันในคำสั่งประกาศเดียวกัน`
          : `Duplicate variable name '${check.name}' in the same Declare statement.`
      };
    }
    seenLower.add(lower);
    names.push(check.name);
  }

  return { valid: true, names };
}

/**
 * Validate a target variable reference (used in Input, Assign, Read):
 * Allows either a scalar variable (`x`) or an array element (`scores[i]`).
 */
export function validateTargetVariable(rawStr, allowArrayIndex = true) {
  const isTh = i18n.currentLang === 'th';
  const target = String(rawStr ?? '').trim();

  if (!target) {
    return {
      valid: false,
      error: isTh
        ? 'กรุณาระบุชื่อตัวแปรปลายทาง'
        : 'Target variable cannot be empty.'
    };
  }

  const bracketPos = target.indexOf('[');
  if (bracketPos !== -1) {
    if (!allowArrayIndex) {
      return {
        valid: false,
        error: isTh
          ? `ไม่สามารถใช้อาร์เรย์ '${target}' ในคำสั่งนี้ได้`
          : `Array indexing '${target}' is not allowed here.`
      };
    }
    if (!target.endsWith(']')) {
      return {
        valid: false,
        error: isTh
          ? `รูปแบบดัชนีอาร์เรย์ '${target}' ไม่ถูกต้อง (ต้องปิดด้วย ']')`
          : `Invalid array reference '${target}' (missing closing ']').`
      };
    }
    const baseName = target.slice(0, bracketPos).trim();
    const indexExpr = target.slice(bracketPos + 1, -1).trim();

    const baseCheck = validateIdentifier(baseName);
    if (!baseCheck.valid) {
      return { valid: false, error: baseCheck.error };
    }
    if (!indexExpr) {
      return {
        valid: false,
        error: isTh
          ? `กรุณาระบุตำแหน่งดัชนีภายในวงเล็บเหลี่ยมของ '${baseName}[...]'`
          : `Array index inside '${baseName}[...]' cannot be empty.`
      };
    }
    return {
      valid: true,
      isArray: true,
      baseName: baseCheck.name,
      indexExpr
    };
  }

  const idCheck = validateIdentifier(target);
  if (!idCheck.valid) {
    return { valid: false, error: idCheck.error };
  }

  return {
    valid: true,
    isArray: false,
    baseName: idCheck.name,
    indexExpr: null
  };
}
