/**
 * AST-Based Expression Parser, Static Type Checker, and Strict Runtime Evaluator
 * - Parses flowchart expressions into a clean Abstract Syntax Tree (AST)
 * - Performs static syntax validation & static type inference before execution
 * - Evaluates AST nodes safely without eval() with strict runtime type enforcement
 */

import { i18n } from './i18n.js';
import { BUILTIN_FUNCTIONS, RESERVED_KEYWORDS } from './validator.js';

export class Evaluator {
  constructor(getVariableCallback) {
    // getVariableCallback(name): returns { name, type, value, isArray, arrayData }
    this.getVariable = getVariableCallback || (() => null);
  }

  // Tokenize an expression string into an array of tokens
  tokenize(input) {
    const isTh = i18n.currentLang === 'th';
    const tokens = [];
    let i = 0;
    const len = input.length;

    while (i < len) {
      const ch = input[i];

      // Skip whitespace
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      // Numbers (Integer or Real)
      if (/\d/.test(ch) || (ch === '.' && i + 1 < len && /\d/.test(input[i + 1]))) {
        let numStr = '';
        let hasDot = false;
        while (i < len && (/\d/.test(input[i]) || input[i] === '.')) {
          if (input[i] === '.') {
            if (hasDot) {
              throw new Error(isTh
                ? `รูปแบบตัวเลขไม่ถูกต้อง '${numStr}.'`
                : `Invalid number format '${numStr}.'`);
            }
            hasDot = true;
          }
          numStr += input[i];
          i++;
        }
        // Reject trailing letters directly attached to a number like 12abc or 5ก
        if (i < len && (/[a-zA-Z_]/.test(input[i]) || /[^\x00-\x7F]/.test(input[i]))) {
          let badSuffix = '';
          while (i < len && !/\s/.test(input[i]) && !'+-*/%^=<>!&()[],'.includes(input[i])) {
            badSuffix += input[i++];
          }
          throw new Error(isTh
            ? `รูปแบบตัวเลขหรือชื่อตัวแปรไม่ถูกต้อง '${numStr}${badSuffix}' (ชื่อตัวแปรห้ามขึ้นต้นด้วยตัวเลข)`
            : `Invalid number or identifier '${numStr}${badSuffix}' (identifiers cannot start with a digit).`);
        }
        tokens.push({
          type: 'NUMBER',
          value: hasDot ? parseFloat(numStr) : parseInt(numStr, 10),
          isReal: hasDot,
          raw: numStr
        });
        continue;
      }

      // Double-quoted Strings ("...") - MUST be properly closed
      if (ch === '"') {
        let strVal = '';
        i++; // skip opening quote
        let closed = false;
        while (i < len) {
          if (input[i] === '"') {
            closed = true;
            i++; // skip closing quote
            break;
          }
          if (input[i] === '\\' && i + 1 < len) {
            i++;
            if (input[i] === 'n') strVal += '\n';
            else if (input[i] === 't') strVal += '\t';
            else if (input[i] === 'r') strVal += '\r';
            else strVal += input[i];
          } else {
            strVal += input[i];
          }
          i++;
        }
        if (!closed) {
          throw new Error(isTh
            ? 'ข้อความไม่ได้ปิดเครื่องหมายคำพูด (") ให้ครบ'
            : 'Unterminated string literal: missing closing double quote (").');
        }
        tokens.push({ type: 'STRING', value: strVal });
        continue;
      }

      // Reject single quotes with clear guidance
      if (ch === "'") {
        throw new Error(isTh
          ? 'ข้อความต้องใช้เครื่องหมายคำพูดคู่ ("...") เท่านั้น ห้ามใช้เครื่องหมายคำพูดเดี่ยว (\'...\')'
          : 'String literals must use double quotes ("..."), not single quotes (\'...\').');
      }

      // Multi-character operators
      const twoChar = input.substr(i, 2);
      if (twoChar === '==' || twoChar === '!=' || twoChar === '<=' || twoChar === '>=' || twoChar === '<>' || twoChar === '&&' || twoChar === '||') {
        let op = twoChar;
        if (op === '<>') op = '!=';
        tokens.push({ type: 'OPERATOR', value: op });
        i += 2;
        continue;
      }

      // Single-character operators & punctuation
      if ('+-*/%^=<>!&()[],'.includes(ch)) {
        let op = ch;
        if (op === '=') op = '=='; // Flowchart equality comparison in expressions/conditions
        tokens.push({ type: 'PUNCT', value: op });
        i++;
        continue;
      }

      // Strictly ASCII Identifiers, booleans, keyword operators
      if (/[a-zA-Z_]/.test(ch)) {
        let ident = '';
        while (i < len && /[a-zA-Z0-9_]/.test(input[i])) {
          ident += input[i];
          i++;
        }
        if (i < len && /[^\x00-\x7F]/.test(input[i])) {
          const badChar = input[i];
          throw new Error(isTh
            ? `ชื่อตัวแปร '${ident}${badChar}...' ไม่ถูกต้อง: ห้ามใช้ภาษาไทยหรืออักขระพิเศษในชื่อตัวแปร`
            : `Invalid identifier '${ident}${badChar}...': non-ASCII characters are not allowed in identifiers.`);
        }

        const lower = ident.toLowerCase();
        if (lower === 'true') {
          tokens.push({ type: 'BOOLEAN', value: true });
        } else if (lower === 'false') {
          tokens.push({ type: 'BOOLEAN', value: false });
        } else if (lower === 'and') {
          tokens.push({ type: 'OPERATOR', value: '&&' });
        } else if (lower === 'or') {
          tokens.push({ type: 'OPERATOR', value: '||' });
        } else if (lower === 'not') {
          tokens.push({ type: 'OPERATOR', value: '!' });
        } else if (lower === 'mod') {
          tokens.push({ type: 'OPERATOR', value: '%' });
        } else {
          tokens.push({ type: 'IDENTIFIER', value: ident });
        }
        continue;
      }

      // Non-ASCII / Thai characters outside string quotes
      if (/[\u0E00-\u0E7F]/.test(ch) || /[^\x00-\x7F]/.test(ch)) {
        let word = '';
        while (i < len && /[^\x00-\x7F]/.test(input[i])) {
          word += input[i++];
        }
        throw new Error(isTh
          ? `ไม่สามารถใช้ข้อความภาษาไทย '${word}' นอกเครื่องหมายคำพูดได้ (หากต้องการแสดงข้อความ กรุณาใส่ "${word}" ครอบ และชื่อตัวแปรต้องเป็นภาษาอังกฤษเท่านั้น)`
          : `Non-ASCII text '${word}' is not allowed outside quotes. Enclose text in double quotes ("${word}") and use English names for variables.`);
      }

      throw new Error(isTh
        ? `พบอักขระที่ไม่ถูกต้อง '${ch}' ในนิพจน์`
        : `Unexpected character '${ch}' in expression.`);
    }

    return tokens;
  }

  /**
   * Parse an expression string into an Abstract Syntax Tree (AST).
   * Throws descriptive syntax errors on invalid syntax, unknown built-ins, or wrong arity.
   */
  static parseAST(exprStr) {
    const isTh = i18n.currentLang === 'th';
    if (exprStr === undefined || exprStr === null || String(exprStr).trim() === '') {
      throw new Error(isTh ? 'นิพจน์ว่างเปล่า กรุณาระบุค่าหรือข้อความ' : 'Expression cannot be empty.');
    }

    const lexer = new Evaluator();
    const tokens = lexer.tokenize(String(exprStr).trim());
    if (tokens.length === 0) {
      throw new Error(isTh ? 'นิพจน์ว่างเปล่า กรุณาระบุค่าหรือข้อความ' : 'Expression cannot be empty.');
    }

    let cursor = 0;
    const referencedVars = [];

    const peek = () => tokens[cursor];
    const consume = (expectedVal) => {
      const t = tokens[cursor];
      if (!t) {
        throw new Error(isTh
          ? `นิพจน์ไม่สมบูรณ์ คาดหวัง ${expectedVal ? `'${expectedVal}'` : 'ค่าหรือตัวแปร'}`
          : `Incomplete expression: expected ${expectedVal ? `'${expectedVal}'` : 'a value'}.`);
      }
      if (expectedVal && t.value !== expectedVal) {
        throw new Error(isTh
          ? `คาดหวัง '${expectedVal}' แต่พบ '${t.value}'`
          : `Expected '${expectedVal}', but found '${t.value}'.`);
      }
      cursor++;
      return t;
    };

    const parseExpr = () => parseOr();

    const parseOr = () => {
      let left = parseAnd();
      while (peek() && peek().value === '||') {
        consume('||');
        const right = parseAnd();
        left = { kind: 'BinaryOp', op: '||', left, right };
      }
      return left;
    };

    const parseAnd = () => {
      let left = parseEquality();
      while (peek() && peek().value === '&&') {
        consume('&&');
        const right = parseEquality();
        left = { kind: 'BinaryOp', op: '&&', left, right };
      }
      return left;
    };

    const parseEquality = () => {
      let left = parseRelational();
      while (peek() && (peek().value === '==' || peek().value === '!=')) {
        const op = consume().value;
        const right = parseRelational();
        left = { kind: 'BinaryOp', op, left, right };
      }
      return left;
    };

    const parseRelational = () => {
      let left = parseConcat();
      while (peek() && (peek().value === '<' || peek().value === '<=' || peek().value === '>' || peek().value === '>=')) {
        const op = consume().value;
        const right = parseConcat();
        left = { kind: 'BinaryOp', op, left, right };
      }
      return left;
    };

    const parseConcat = () => {
      let left = parseAddSub();
      while (peek() && peek().value === '&') {
        consume('&');
        const right = parseAddSub();
        left = { kind: 'BinaryOp', op: '&', left, right };
      }
      return left;
    };

    const parseAddSub = () => {
      let left = parseMulDiv();
      while (peek() && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseMulDiv();
        left = { kind: 'BinaryOp', op, left, right };
      }
      return left;
    };

    const parseMulDiv = () => {
      let left = parsePower();
      while (peek() && (peek().value === '*' || peek().value === '/' || peek().value === '%')) {
        const op = consume().value;
        const right = parsePower();
        left = { kind: 'BinaryOp', op, left, right };
      }
      return left;
    };

    const parsePower = () => {
      let left = parseUnary();
      if (peek() && peek().value === '^') {
        consume('^');
        const right = parsePower(); // right-associative
        left = { kind: 'BinaryOp', op: '^', left, right };
      }
      return left;
    };

    const parseUnary = () => {
      if (peek() && (peek().value === '-' || peek().value === '+' || peek().value === '!')) {
        const op = consume().value;
        const operand = parseUnary();
        return { kind: 'UnaryOp', op, operand };
      }
      return parsePostfix();
    };

    const parsePostfix = () => {
      let node = parsePrimary();
      while (peek() && peek().value === '[') {
        consume('[');
        const index = parseExpr();
        consume(']');
        node = { kind: 'IndexAccess', target: node, index };
      }
      return node;
    };

    const parsePrimary = () => {
      const token = peek();
      if (!token) {
        throw new Error(isTh ? 'นิพจน์ไม่สมบูรณ์' : 'Unexpected end of expression.');
      }

      if (token.type === 'NUMBER') {
        consume();
        return { kind: 'NumberLiteral', value: token.value, isReal: token.isReal, raw: token.raw };
      }

      if (token.type === 'STRING') {
        consume();
        return { kind: 'StringLiteral', value: token.value };
      }

      if (token.type === 'BOOLEAN') {
        consume();
        return { kind: 'BooleanLiteral', value: token.value };
      }

      if (token.value === '(') {
        consume('(');
        const inner = parseExpr();
        consume(')');
        return { kind: 'Group', expr: inner };
      }

      if (token.type === 'IDENTIFIER') {
        const name = consume().value;
        const lower = name.toLowerCase();

        // Function call
        if (peek() && peek().value === '(') {
          const arity = BUILTIN_FUNCTIONS[lower];
          if (!arity) {
            throw new Error(isTh
              ? `ไม่รู้จักฟังก์ชัน '${name}()'`
              : `Unknown function '${name}()'.`);
          }
          consume('(');
          const args = [];
          if (peek() && peek().value !== ')') {
            args.push(parseExpr());
            while (peek() && peek().value === ',') {
              consume(',');
              args.push(parseExpr());
            }
          }
          consume(')');
          if (args.length < arity[0] || args.length > arity[1]) {
            throw new Error(isTh
              ? `ฟังก์ชัน '${name}()' ต้องการพารามิเตอร์ ${arity[0] === arity[1] ? arity[0] : `${arity[0]}-${arity[1]}`} ค่า แต่ได้รับ ${args.length} ค่า`
              : `Function '${name}()' expects ${arity[0] === arity[1] ? arity[0] : `${arity[0]}-${arity[1]}`} argument(s), got ${args.length}.`);
          }
          return { kind: 'CallExpr', callee: name, lowerName: lower, args };
        }

        // Reject reserved keyword used as a bare identifier
        if (RESERVED_KEYWORDS.has(lower)) {
          throw new Error(isTh
            ? `ไม่สามารถใช้คำสงวน '${name}' เป็นตัวแปรได้ (หากต้องการแสดงข้อความ กรุณาใส่ "${name}")`
            : `Reserved keyword '${name}' cannot be used as a variable. To output text, enclose it in quotes ("${name}").`);
        }

        referencedVars.push(name);
        return { kind: 'Identifier', name };
      }

      throw new Error(isTh
        ? `พบสัญลักษณ์ที่ไม่ถูกต้อง '${token.value}' ในนิพจน์`
        : `Unexpected token '${token.value}' in expression.`);
    };

    const ast = parseExpr();
    if (cursor < tokens.length) {
      const extra = tokens[cursor];
      throw new Error(isTh
        ? `รูปแบบนิพจน์ไม่ถูกต้อง พบข้อความส่วนเกิน '${extra.value}' (หากต้องการต่อข้อความให้ใช้เครื่องหมาย '&' หรือตรวจสอบเครื่องหมายคำพูด)`
        : `Invalid syntax: unexpected token '${extra.value}' (use '&' to join strings or check operators/quotes).`);
    }

    return { ast, referencedVars };
  }

  /**
   * Syntax-only validation without evaluating runtime variable values.
   * Returns { valid: true, ast, referencedVars } or { valid: false, error, referencedVars: [] }.
   */
  static validateSyntax(exprStr) {
    try {
      const { ast, referencedVars } = Evaluator.parseAST(exprStr);
      return { valid: true, ast, referencedVars };
    } catch (err) {
      return { valid: false, ast: null, referencedVars: [], error: err.message };
    }
  }

  /**
   * Static Type Inference & Type Checking on an AST before execution!
   * @param {Object} ast - Parsed AST node
   * @param {Map<string, {name: string, varType: string, isArray: boolean}>} declaredMap - lowercase -> var info
   * @returns {{ valid: true, type: string } | { valid: false, error: string }}
   */
  static inferType(ast, declaredMap) {
    const isTh = i18n.currentLang === 'th';
    const isNumeric = (t) => t === 'Integer' || t === 'Real';
    const typeName = (t) => i18n.typeLabel(t);

    const walk = (node, allowArray = false) => {
      switch (node.kind) {
        case 'NumberLiteral':
          return node.isReal ? 'Real' : 'Integer';

        case 'StringLiteral':
          return 'String';

        case 'BooleanLiteral':
          return 'Boolean';

        case 'Group':
          return walk(node.expr, allowArray);

        case 'Identifier': {
          const info = declaredMap.get(node.name.toLowerCase());
          if (!info) {
            throw new Error(isTh
              ? `ยังไม่ได้ประกาศตัวแปร '${node.name}'`
              : `Variable '${node.name}' is not declared.`);
          }
          if (info.isArray && !allowArray) {
            throw new Error(isTh
              ? `ไม่สามารถใช้อาร์เรย์ '${info.name}' โดยไม่ระบุดัชนีได้ (เช่น ${info.name}[0])`
              : `Cannot use array '${info.name}' without an index (e.g. ${info.name}[0]).`);
          }
          return info.isArray ? `Array<${info.varType}>` : info.varType;
        }

        case 'IndexAccess': {
          const targetType = walk(node.target, true);
          const idxType = walk(node.index, false);
          if (!isNumeric(idxType)) {
            throw new Error(isTh
              ? `ดัชนีอาร์เรย์ต้องเป็นตัวเลขเท่านั้น (ได้รับชนิด ${typeName(idxType)})`
              : `Array index must be numeric (got ${idxType}).`);
          }
          if (targetType.startsWith('Array<')) {
            return targetType.slice(6, -1);
          }
          if (targetType === 'String') {
            return 'String';
          }
          throw new Error(isTh
            ? `ไม่สามารถอ้างอิงดัชนีจากข้อมูลชนิด ${typeName(targetType)} ได้`
            : `Cannot index a value of type ${targetType}.`);
        }

        case 'UnaryOp': {
          const t = walk(node.operand, false);
          if (node.op === '!') {
            if (t !== 'Boolean') {
              throw new Error(isTh
                ? `ตัวดำเนินการตรรกะ 'NOT' ใช้ได้เฉพาะกับชนิดบูลีน (Boolean) เท่านั้น`
                : `Logical operator 'NOT' requires a Boolean operand (got ${t}).`);
            }
            return 'Boolean';
          }
          if (!isNumeric(t)) {
            throw new Error(isTh
              ? `ตัวดำเนินการ '${node.op}' ใช้ได้เฉพาะกับตัวเลขเท่านั้น`
              : `Unary operator '${node.op}' requires a numeric operand (got ${t}).`);
          }
          return t;
        }

        case 'BinaryOp': {
          const lt = walk(node.left, false);
          const rt = walk(node.right, false);

          if (node.op === '&') {
            return 'String';
          }
          if (node.op === '+') {
            if (lt === 'String' || rt === 'String') {
              throw new Error(isTh
                ? `ไม่สามารถใช้เครื่องหมาย '+' กับข้อความได้ กรุณาใช้เครื่องหมาย '&' เพื่อเชื่อมต่อข้อความ`
                : `Cannot use '+' with String values. Use '&' to concatenate strings.`);
            }
            if (!isNumeric(lt) || !isNumeric(rt)) {
              throw new Error(isTh
                ? `ตัวดำเนินการ '+' ใช้ได้เฉพาะกับตัวเลขเท่านั้น`
                : `Operator '+' requires numeric operands.`);
            }
            return (lt === 'Real' || rt === 'Real') ? 'Real' : 'Integer';
          }
          if (node.op === '-' || node.op === '*' || node.op === '/' || node.op === '%' || node.op === '^') {
            if (!isNumeric(lt) || !isNumeric(rt)) {
              throw new Error(isTh
                ? `ตัวดำเนินการ '${node.op}' ใช้ได้เฉพาะกับตัวเลขเท่านั้น`
                : `Operator '${node.op}' requires numeric operands.`);
            }
            if (node.op === '/' || node.op === '^') return 'Real';
            return (lt === 'Real' || rt === 'Real') ? 'Real' : 'Integer';
          }
          if (node.op === '&&' || node.op === '||') {
            if (lt !== 'Boolean' || rt !== 'Boolean') {
              throw new Error(isTh
                ? `ตัวดำเนินการตรรกะ '${node.op === '&&' ? 'AND' : 'OR'}' ใช้ได้เฉพาะกับค่าความจริง (Boolean) เท่านั้น`
                : `Logical operator '${node.op}' requires Boolean operands.`);
            }
            return 'Boolean';
          }
          if (node.op === '<' || node.op === '<=' || node.op === '>' || node.op === '>=') {
            const ok = (isNumeric(lt) && isNumeric(rt)) || (lt === 'String' && rt === 'String');
            if (!ok) {
              throw new Error(isTh
                ? `ตัวดำเนินการ '${node.op}' ใช้เปรียบเทียบได้เฉพาะตัวเลขกับตัวเลข หรือข้อความกับข้อความเท่านั้น`
                : `Operator '${node.op}' can only compare numbers with numbers or strings with strings.`);
            }
            return 'Boolean';
          }
          if (node.op === '==' || node.op === '!=') {
            const ok = (isNumeric(lt) && isNumeric(rt)) || lt === rt;
            if (!ok) {
              throw new Error(isTh
                ? `ไม่สามารถเปรียบเทียบค่าคนละชนิดข้อมูลได้ (${typeName(lt)} กับ ${typeName(rt)})`
                : `Cannot compare incompatible types (${lt} vs ${rt}).`);
            }
            return 'Boolean';
          }
          return 'Real';
        }

        case 'CallExpr': {
          const argTypes = node.args.map(a => walk(a, false));
          const fn = node.lowerName;
          if (['abs', 'floor', 'ceil', 'round', 'min', 'max'].includes(fn)) {
            if (!argTypes.every(isNumeric)) {
              throw new Error(isTh
                ? `ฟังก์ชัน '${node.callee}()' ต้องการอาร์กิวเมนต์เป็นตัวเลขเท่านั้น`
                : `Function '${node.callee}()' requires numeric arguments.`);
            }
            if (['floor', 'ceil', 'round'].includes(fn)) return 'Integer';
            return argTypes.includes('Real') ? 'Real' : 'Integer';
          }
          if (['sqrt', 'sin', 'cos', 'tan', 'arcsin', 'asin', 'arccos', 'acos', 'arctan', 'atan', 'log', 'ln', 'log10', 'exp'].includes(fn)) {
            if (!argTypes.every(isNumeric)) {
              throw new Error(isTh
                ? `ฟังก์ชัน '${node.callee}()' ต้องการอาร์กิวเมนต์เป็นตัวเลขเท่านั้น`
                : `Function '${node.callee}()' requires numeric arguments.`);
            }
            return 'Real';
          }
          if (fn === 'random') {
            if (argTypes.length === 1 && !isNumeric(argTypes[0])) {
              throw new Error(isTh ? `ฟังก์ชัน 'random()' ต้องการตัวเลขเท่านั้น` : `Function 'random()' requires a numeric argument.`);
            }
            return argTypes.length === 0 ? 'Real' : 'Integer';
          }
          if (fn === 'len' || fn === 'length' || fn === 'tocode') {
            if (argTypes[0] !== 'String') {
              throw new Error(isTh ? `ฟังก์ชัน '${node.callee}()' ใช้ได้เฉพาะกับข้อความ (String)` : `Function '${node.callee}()' requires a String argument.`);
            }
            return 'Integer';
          }
          if (fn === 'tochar') {
            if (!isNumeric(argTypes[0])) {
              throw new Error(isTh ? `ฟังก์ชัน 'toChar()' ต้องการตัวเลขเท่านั้น` : `Function 'toChar()' requires a numeric argument.`);
            }
            return 'String';
          }
          if (fn === 'char') {
            if (argTypes[0] !== 'String' || !isNumeric(argTypes[1])) {
              throw new Error(isTh ? `ฟังก์ชัน 'char(ข้อความ, ดัชนี)' ต้องการข้อความและตัวเลข` : `Function 'char(str, idx)' requires String and numeric arguments.`);
            }
            return 'String';
          }
          if (fn === 'tointeger' || fn === 'int') return 'Integer';
          if (fn === 'toreal' || fn === 'float') return 'Real';
          if (fn === 'tostring' || fn === 'str') return 'String';
          return 'Real';
        }
      }
    };

    try {
      const inferred = walk(ast, false);
      return { valid: true, type: inferred };
    } catch (err) {
      return { valid: false, error: err.message };
    }
  }

  /**
   * Check whether an inferred source expression type can be assigned to a target variable type.
   */
  static isAssignableType(sourceType, targetType) {
    if (targetType === sourceType) return true;
    // Numeric coercion: Integer <-> Real is valid in standard flowchart semantics
    if ((targetType === 'Integer' || targetType === 'Real') && (sourceType === 'Integer' || sourceType === 'Real')) {
      return true;
    }
    return false;
  }

  // Evaluate an expression string by parsing AST then evaluating nodes
  evaluate(exprStr) {
    const { ast } = Evaluator.parseAST(exprStr);
    const val = this.evalNode(ast, false);
    this._assertNotArrayRef(val);
    return val;
  }

  _assertNotArrayRef(val) {
    const isTh = i18n.currentLang === 'th';
    if (typeof val === 'object' && val !== null && val._isArrayRef) {
      throw new Error(isTh
        ? `ไม่สามารถใช้อาร์เรย์ '${val.name}' โดยไม่ระบุดัชนีได้ (เช่น ${val.name}[0])`
        : `Cannot use array '${val.name}' without an index (e.g. ${val.name}[0]).`);
    }
  }

  _assertNumber(val, op) {
    const isTh = i18n.currentLang === 'th';
    this._assertNotArrayRef(val);
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      throw new Error(isTh
        ? `ตัวดำเนินการ '${op}' ใช้ได้เฉพาะกับตัวเลขเท่านั้น (ได้รับชนิด ${Evaluator.jsTypeLabel(val)})`
        : `Operator '${op}' requires numeric operands (got ${Evaluator.jsTypeLabel(val)}).`);
    }
  }

  _assertBoolean(val, op) {
    const isTh = i18n.currentLang === 'th';
    this._assertNotArrayRef(val);
    if (typeof val !== 'boolean') {
      throw new Error(isTh
        ? `ตัวดำเนินการตรรกะ '${op}' ใช้ได้เฉพาะกับค่าความจริง (จริง/เท็จ) เท่านั้น`
        : `Logical operator '${op}' requires Boolean operands.`);
    }
  }

  evalNode(node, allowArray = false) {
    const isTh = i18n.currentLang === 'th';

    switch (node.kind) {
      case 'NumberLiteral':
      case 'StringLiteral':
      case 'BooleanLiteral':
        return node.value;

      case 'Group':
        return this.evalNode(node.expr, allowArray);

      case 'Identifier': {
        const varInfo = this.getVariable(node.name);
        if (!varInfo) {
          throw new Error(isTh
            ? `ยังไม่ได้ประกาศตัวแปร '${node.name}' (หากต้องการแสดงข้อความ กรุณาใส่ "${node.name}" ครอบ)`
            : `Variable '${node.name}' is not declared. (To display text, enclose it in quotes: "${node.name}")`);
        }
        if (varInfo.isArray) {
          if (!allowArray) {
            throw new Error(isTh
              ? `ไม่สามารถใช้อาร์เรย์ '${varInfo.name}' โดยไม่ระบุดัชนีได้ (เช่น ${varInfo.name}[0])`
              : `Cannot use array '${varInfo.name}' without an index (e.g. ${varInfo.name}[0]).`);
          }
          return { _isArrayRef: true, name: varInfo.name, array: varInfo.arrayData };
        }
        if (varInfo.value === undefined || varInfo.value === null) {
          throw new Error(isTh
            ? `ตัวแปร '${varInfo.name}' ถูกใช้งานก่อนกำหนดค่า`
            : `Variable '${varInfo.name}' is used before being assigned a value.`);
        }
        return varInfo.value;
      }

      case 'IndexAccess': {
        const target = this.evalNode(node.target, true);
        const indexVal = this.evalNode(node.index, false);
        this._assertNumber(indexVal, '[]');
        const idx = Math.floor(indexVal);

        if (typeof target === 'object' && target !== null && target._isArrayRef) {
          if (idx < 0 || idx >= target.array.length) {
            throw new Error(isTh
              ? `ดัชนีอาร์เรย์เกินขอบเขต: ดัชนี ${idx} จากขนาด ${target.array.length}`
              : `Array index out of bounds: index ${idx}, size ${target.array.length}`);
          }
          return target.array[idx];
        }
        if (typeof target === 'string') {
          if (idx < 0 || idx >= target.length) {
            throw new Error(isTh
              ? `ดัชนีข้อความเกินขอบเขต: ดัชนี ${idx} จากความยาว ${target.length}`
              : `String index out of bounds: index ${idx}, length ${target.length}`);
          }
          return target[idx];
        }
        throw new Error(isTh
          ? 'ไม่สามารถอ้างอิงดัชนีจากตัวแปรที่ไม่ใช่อาร์เรย์ได้'
          : 'Cannot index a non-array variable.');
      }

      case 'UnaryOp': {
        const val = this.evalNode(node.operand, false);
        if (node.op === '-') {
          this._assertNumber(val, '-');
          return -val;
        }
        if (node.op === '+') {
          this._assertNumber(val, '+');
          return +val;
        }
        if (node.op === '!') {
          this._assertBoolean(val, 'NOT');
          return !val;
        }
        throw new Error(`Unsupported unary operator: ${node.op}`);
      }

      case 'BinaryOp': {
        const { op } = node;
        if (op === '&&') {
          const left = this.evalNode(node.left, false);
          this._assertBoolean(left, 'AND');
          const right = this.evalNode(node.right, false);
          this._assertBoolean(right, 'AND');
          return left && right;
        }
        if (op === '||') {
          const left = this.evalNode(node.left, false);
          this._assertBoolean(left, 'OR');
          const right = this.evalNode(node.right, false);
          this._assertBoolean(right, 'OR');
          return left || right;
        }

        const left = this.evalNode(node.left, false);
        const right = this.evalNode(node.right, false);
        this._assertNotArrayRef(left);
        this._assertNotArrayRef(right);

        if (op === '&') {
          return String(left ?? '') + String(right ?? '');
        }
        if (op === '+') {
          if (typeof left === 'string' || typeof right === 'string') {
            throw new Error(isTh
              ? `ไม่สามารถใช้เครื่องหมาย '+' กับข้อความได้ กรุณาใช้เครื่องหมาย '&' เพื่อเชื่อมต่อข้อความ`
              : `Cannot use '+' with String values. Use '&' to concatenate strings.`);
          }
          this._assertNumber(left, '+');
          this._assertNumber(right, '+');
          return left + right;
        }
        if (op === '-') {
          this._assertNumber(left, '-');
          this._assertNumber(right, '-');
          return left - right;
        }
        if (op === '*') {
          this._assertNumber(left, '*');
          this._assertNumber(right, '*');
          return left * right;
        }
        if (op === '/') {
          this._assertNumber(left, '/');
          this._assertNumber(right, '/');
          if (right === 0) throw new Error(isTh ? 'ไม่สามารถหารด้วยศูนย์ได้' : 'Division by zero error.');
          return left / right;
        }
        if (op === '%') {
          this._assertNumber(left, '%');
          this._assertNumber(right, '%');
          if (right === 0) throw new Error(isTh ? 'ไม่สามารถหารเอาเศษด้วยศูนย์ได้' : 'Modulo by zero error.');
          return left % right;
        }
        if (op === '^') {
          this._assertNumber(left, '^');
          this._assertNumber(right, '^');
          const res = Math.pow(left, right);
          if (!Number.isFinite(res)) {
            throw new Error(isTh ? 'ผลลัพธ์การยกกำลังไม่ถูกต้องทางคณิตศาสตร์' : 'Invalid exponentiation result.');
          }
          return res;
        }
        if (op === '==' || op === '!=') {
          if (typeof left !== typeof right) {
            throw new Error(isTh
              ? `ไม่สามารถเปรียบเทียบค่าคนละชนิดข้อมูลได้ (${Evaluator.jsTypeLabel(left)} กับ ${Evaluator.jsTypeLabel(right)})`
              : `Cannot compare values of different types (${Evaluator.jsTypeLabel(left)} vs ${Evaluator.jsTypeLabel(right)}).`);
          }
          return op === '==' ? (left === right) : (left !== right);
        }
        if (op === '<' || op === '<=' || op === '>' || op === '>=') {
          const validPair = (typeof left === 'number' && typeof right === 'number') ||
                            (typeof left === 'string' && typeof right === 'string');
          if (!validPair) {
            throw new Error(isTh
              ? `ตัวดำเนินการ '${op}' ใช้เปรียบเทียบได้เฉพาะตัวเลขกับตัวเลข หรือข้อความกับข้อความเท่านั้น`
              : `Operator '${op}' can only compare numbers with numbers or strings with strings.`);
          }
          if (op === '<') return left < right;
          if (op === '<=') return left <= right;
          if (op === '>') return left > right;
          return left >= right;
        }
        throw new Error(`Unsupported binary operator: ${op}`);
      }

      case 'CallExpr': {
        const args = node.args.map(a => {
          const v = this.evalNode(a, false);
          this._assertNotArrayRef(v);
          return v;
        });
        return this.callBuiltin(node.callee, args);
      }

      default:
        throw new Error(`Unknown AST node: ${node.kind}`);
    }
  }

  // Built-in functions with strict argument validation
  callBuiltin(funcName, args) {
    const isTh = i18n.currentLang === 'th';
    const fn = funcName.toLowerCase();
    const arity = BUILTIN_FUNCTIONS[fn];

    if (!arity) {
      throw new Error(isTh ? `ไม่รู้จักฟังก์ชัน '${funcName}()'` : `Unknown function '${funcName}()'.`);
    }
    if (args.length < arity[0] || args.length > arity[1]) {
      throw new Error(isTh
        ? `ฟังก์ชัน '${funcName}()' ต้องการพารามิเตอร์ ${arity[0] === arity[1] ? arity[0] : `${arity[0]}-${arity[1]}`} ค่า แต่ได้รับ ${args.length} ค่า`
        : `Function '${funcName}()' expects ${arity[0] === arity[1] ? arity[0] : `${arity[0]}-${arity[1]}`} argument(s), got ${args.length}.`);
    }

    const needNum = (v) => {
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        throw new Error(isTh
          ? `ฟังก์ชัน '${funcName}()' ต้องการอาร์กิวเมนต์เป็นตัวเลขเท่านั้น`
          : `Function '${funcName}()' requires numeric arguments.`);
      }
      return v;
    };

    switch (fn) {
      case 'abs': return Math.abs(needNum(args[0]));
      case 'sqrt': {
        const v = needNum(args[0]);
        if (v < 0) throw new Error(isTh ? 'ไม่สามารถหารากที่สองของจำนวนติดลบได้' : 'Cannot take square root of a negative number.');
        return Math.sqrt(v);
      }
      case 'sin': return Math.sin(needNum(args[0]));
      case 'cos': return Math.cos(needNum(args[0]));
      case 'tan': return Math.tan(needNum(args[0]));
      case 'arcsin':
      case 'asin': {
        const v = needNum(args[0]);
        if (v < -1 || v > 1) throw new Error(isTh ? 'ค่าของ arcsin ต้องอยู่ระหว่าง -1 ถึง 1' : 'arcsin argument must be between -1 and 1.');
        return Math.asin(v);
      }
      case 'arccos':
      case 'acos': {
        const v = needNum(args[0]);
        if (v < -1 || v > 1) throw new Error(isTh ? 'ค่าของ arccos ต้องอยู่ระหว่าง -1 ถึง 1' : 'arccos argument must be between -1 and 1.');
        return Math.acos(v);
      }
      case 'arctan':
      case 'atan': return Math.atan(needNum(args[0]));
      case 'log':
      case 'ln': {
        const v = needNum(args[0]);
        if (v <= 0) throw new Error(isTh ? 'ค่าของ log ต้องมากกว่า 0' : 'log argument must be greater than 0.');
        return Math.log(v);
      }
      case 'log10': {
        const v = needNum(args[0]);
        if (v <= 0) throw new Error(isTh ? 'ค่าของ log10 ต้องมากกว่า 0' : 'log10 argument must be greater than 0.');
        return Math.log10(v);
      }
      case 'exp': return Math.exp(needNum(args[0]));
      case 'min': return Math.min(needNum(args[0]), needNum(args[1]));
      case 'max': return Math.max(needNum(args[0]), needNum(args[1]));
      case 'floor': return Math.floor(needNum(args[0]));
      case 'ceil': return Math.ceil(needNum(args[0]));
      case 'round': return Math.round(needNum(args[0]));
      case 'len':
      case 'length': {
        if (typeof args[0] !== 'string') {
          throw new Error(isTh ? `ฟังก์ชัน '${funcName}()' ใช้ได้เฉพาะกับข้อความ (String)` : `Function '${funcName}()' requires a String argument.`);
        }
        return args[0].length;
      }
      case 'random': {
        if (args.length === 0) return Math.random();
        const max = Math.floor(needNum(args[0]));
        if (max <= 0) throw new Error(isTh ? 'ค่าใน random(n) ต้องมากกว่า 0' : 'random(n) requires n > 0.');
        return Math.floor(Math.random() * max);
      }
      case 'tointeger':
      case 'int':
        return Evaluator.castToType(args[0], 'Integer', typeof args[0] === 'string');
      case 'toreal':
      case 'float':
        return Evaluator.castToType(args[0], 'Real', typeof args[0] === 'string');
      case 'tostring':
      case 'str':
        return String(args[0]);
      case 'tochar':
        return String.fromCharCode(Math.floor(needNum(args[0])));
      case 'tocode': {
        if (typeof args[0] !== 'string' || args[0].length === 0) {
          throw new Error(isTh ? 'toCode() ต้องการข้อความอย่างน้อย 1 ตัวอักษร' : 'toCode() requires a non-empty string.');
        }
        return args[0].charCodeAt(0);
      }
      case 'char': {
        if (typeof args[0] !== 'string') {
          throw new Error(isTh ? 'อาร์กิวเมนต์แรกของ char() ต้องเป็นข้อความ' : 'First argument of char() must be a String.');
        }
        const idx = Math.floor(needNum(args[1]));
        if (idx < 0 || idx >= args[0].length) {
          throw new Error(isTh ? `ดัชนีข้อความเกินขอบเขต: ${idx}` : `String index out of bounds: ${idx}`);
        }
        return args[0][idx];
      }
      default:
        throw new Error(isTh ? `ไม่รู้จักฟังก์ชัน '${funcName}()'` : `Unknown function '${funcName}()'.`);
    }
  }

  static jsTypeLabel(val) {
    const isTh = i18n.currentLang === 'th';
    if (typeof val === 'number') return isTh ? 'ตัวเลข' : 'Number';
    if (typeof val === 'string') return isTh ? 'ข้อความ (String)' : 'String';
    if (typeof val === 'boolean') return isTh ? 'บูลีน (Boolean)' : 'Boolean';
    return String(typeof val);
  }

  static castToType(val, type, isFromUserInput = false) {
    const isTh = i18n.currentLang === 'th';

    switch (type) {
      case 'Integer': {
        if (isFromUserInput) {
          const s = String(val ?? '').trim();
          if (!/^[+-]?\d+$/.test(s)) {
            throw new Error(isTh
              ? `ค่า '${s}' ไม่ใช่จำนวนเต็ม (Integer) กรุณาป้อนตัวเลขจำนวนเต็มเท่านั้น เช่น 10 หรือ -5`
              : `Invalid Integer input '${s}'. Please enter a whole number (e.g. 10 or -5).`);
          }
          return parseInt(s, 10);
        }
        if (typeof val !== 'number' || !Number.isFinite(val)) {
          throw new Error(isTh
            ? `ชนิดข้อมูลไม่ตรงกัน: ไม่สามารถกำหนดค่าชนิด ${Evaluator.jsTypeLabel(val)} ('${val}') ให้ตัวแปรชนิด จำนวนเต็ม (Integer) ได้`
            : `Type mismatch: Cannot assign ${Evaluator.jsTypeLabel(val)} ('${val}') to an Integer variable.`);
        }
        return Math.trunc(val);
      }

      case 'Real': {
        if (isFromUserInput) {
          const s = String(val ?? '').trim();
          if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) {
            throw new Error(isTh
              ? `ค่า '${s}' ไม่ใช่จำนวนจริง (Real) กรุณาป้อนตัวเลขเท่านั้น เช่น 3.14 หรือ 25`
              : `Invalid Real input '${s}'. Please enter a valid number (e.g. 3.14 or 25).`);
          }
          return parseFloat(s);
        }
        if (typeof val !== 'number' || !Number.isFinite(val)) {
          throw new Error(isTh
            ? `ชนิดข้อมูลไม่ตรงกัน: ไม่สามารถกำหนดค่าชนิด ${Evaluator.jsTypeLabel(val)} ('${val}') ให้ตัวแปรชนิด จำนวนจริง (Real) ได้`
            : `Type mismatch: Cannot assign ${Evaluator.jsTypeLabel(val)} ('${val}') to a Real variable.`);
        }
        return val;
      }

      case 'String': {
        if (isFromUserInput) {
          return String(val ?? '');
        }
        if (typeof val !== 'string') {
          throw new Error(isTh
            ? `ชนิดข้อมูลไม่ตรงกัน: ไม่สามารถกำหนดค่าชนิด ${Evaluator.jsTypeLabel(val)} ให้ตัวแปรชนิด ข้อความ (String) ได้โดยตรง (ใช้ toString() หรือเครื่องหมาย &)`
            : `Type mismatch: Cannot assign ${Evaluator.jsTypeLabel(val)} directly to a String variable (use toString() or '&').`);
        }
        return val;
      }

      case 'Boolean': {
        if (isFromUserInput) {
          const s = String(val ?? '').trim().toLowerCase();
          if (s === 'true') return true;
          if (s === 'false') return false;
          throw new Error(isTh
            ? `ค่า '${val}' ไม่ใช่บูลีน (Boolean) กรุณาป้อน true หรือ false เท่านั้น`
            : `Invalid Boolean input '${val}'. Please enter true or false.`);
        }
        if (typeof val !== 'boolean') {
          throw new Error(isTh
            ? `ชนิดข้อมูลไม่ตรงกัน: ไม่สามารถกำหนดค่าชนิด ${Evaluator.jsTypeLabel(val)} ให้ตัวแปรชนิด บูลีน (Boolean) ได้`
            : `Type mismatch: Cannot assign ${Evaluator.jsTypeLabel(val)} to a Boolean variable.`);
        }
        return val;
      }

      default:
        return val;
    }
  }
}
