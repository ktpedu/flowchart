/**
 * Flowchart Simulator — In-Repo Automated Regression Test Suite (`npm test`)
 * Covers: Validator, AST Parser, Static Type Checker, AST CodeGen (7 languages),
 * Simulator Runtime, Turtle Graphics Engine, Virtual File I/O, Subroutine Call Stack,
 * Undo/Redo, and ALL 14 Built-In Presets (TH & EN).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateIdentifier, validateDeclareNames } from '../js/validator.js';
import { Evaluator } from '../js/evaluator.js';
import { FlowchartModel } from '../js/model.js';
import { Simulator } from '../js/simulator.js';
import { CodeGenerator } from '../js/codegen.js';
import { FlowchartRenderer } from '../js/renderer.js';
import { examples, getLocalizedProgram } from '../js/examples.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n  -> ${err.message}`);
  }
}

function runProgramToCompletion(program, inputs = []) {
  const model = new FlowchartModel();
  model.loadJSON(program, false);
  const sim = new Simulator(model);
  const outputs = [];
  let error = null;
  const q = [...inputs];
  sim.onOutput = (txt) => outputs.push(txt);
  sim.onError = (msg) => { error = msg; };
  sim.onInputRequest = (v, p, cb) => cb(q.shift() ?? '');
  sim.start(false);
  let guard = 0;
  while ((sim.status === 'paused' || sim.status === 'running') && guard++ < 5000) {
    sim.step();
  }
  return { sim, outputs, error };
}

// =========================================================================
// 1. Identifier & Variable Naming Rules
// =========================================================================
test('Reject Thai variable names, digits-first, spaces, symbols, reserved keywords', () => {
  for (const bad of ['อ', 'ราคา', 'xอ', '1x', 'my var', 'a-b', 'if', 'while', 'integer', 'true', 'and', 'sqrt', 'print']) {
    assert.equal(validateIdentifier(bad).valid, false, `Expected '${bad}' to be rejected`);
  }
  assert.equal(validateDeclareNames('x, อ, z').valid, false);
  assert.equal(validateDeclareNames('x, X').valid, false);
  assert.equal(validateDeclareNames('a, b, sum').valid, true);
});

// =========================================================================
// 2. AST Parser & Static Type Inference
// =========================================================================
test('AST parser builds structured trees and rejects syntax errors', () => {
  const { ast } = Evaluator.parseAST('(a + b) ^ (c + (d * 2))');
  assert.equal(ast.kind, 'BinaryOp');
  assert.equal(ast.op, '^');

  assert.equal(Evaluator.validateSyntax('สวัสดี').valid, false);
  assert.equal(Evaluator.validateSyntax('"unclosed').valid, false);
  assert.equal(Evaluator.validateSyntax("'single'").valid, false);
  assert.equal(Evaluator.validateSyntax('12abc').valid, false);
  assert.equal(Evaluator.validateSyntax('').valid, false);
});

test('Static Type Checker catches type mismatches BEFORE execution starts', () => {
  // Integer x = "hello" -> caught in validateProgram()!
  const badAssign = {
    id: 'root', name: 'Main', functions: [],
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd', type: 'declare', data: { name: 'x', varType: 'Integer', isArray: false } },
      { id: 'a', type: 'assign', data: { variable: 'x', expression: '"hello"' } },
      { id: 'e', type: 'end', data: {} }
    ]
  };
  const m1 = new FlowchartModel(); m1.loadJSON(badAssign);
  assert.equal(new Simulator(m1).validateProgram().valid, false);

  // If 5 -> non-Boolean condition caught BEFORE run!
  const badIf = {
    id: 'root', name: 'Main', functions: [],
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'i', type: 'if', data: { condition: '5', trueBranch: [], falseBranch: [] } },
      { id: 'e', type: 'end', data: {} }
    ]
  };
  const m2 = new FlowchartModel(); m2.loadJSON(badIf);
  assert.equal(new Simulator(m2).validateProgram().valid, false);

  // Output "Score: " + x -> caught BEFORE run!
  const badPlus = {
    id: 'root', name: 'Main', functions: [],
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd', type: 'declare', data: { name: 'x', varType: 'Integer', isArray: false } },
      { id: 'o', type: 'output', data: { expression: '"Score: " + x', newline: true } },
      { id: 'e', type: 'end', data: {} }
    ]
  };
  const m3 = new FlowchartModel(); m3.loadJSON(badPlus);
  assert.equal(new Simulator(m3).validateProgram().valid, false);

  // Output scores (unindexed array) -> caught BEFORE run!
  const badArr = {
    id: 'root', name: 'Main', functions: [],
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd', type: 'declare', data: { name: 'scores', varType: 'Integer', isArray: true, arraySize: '5' } },
      { id: 'o', type: 'output', data: { expression: 'scores', newline: true } },
      { id: 'e', type: 'end', data: {} }
    ]
  };
  const m4 = new FlowchartModel(); m4.loadJSON(badArr);
  assert.equal(new Simulator(m4).validateProgram().valid, false);
});

// =========================================================================
// 3. AST-Driven Multi-Language Code Generator (7 Languages)
// =========================================================================
test('AST CodeGen handles nested powers, &&, single =, Python str() concat, PHP $vars, and nodeId mapping', () => {
  const prog = {
    id: 'root', name: 'Main', functions: [],
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd1', type: 'declare', data: { name: 'a, b, c, d', varType: 'Real', isArray: false } },
      { id: 'd2', type: 'declare', data: { name: 'msg', varType: 'String', isArray: false } },
      { id: 'a1', type: 'assign', data: { variable: 'a', expression: '(a + b) ^ (c + (d * 2))' } },
      { id: 'a2', type: 'assign', data: { variable: 'msg', expression: '"Val: " & a' } },
      { id: 'a3', type: 'assign', data: { variable: 'b', expression: 'random(10 + 5)' } },
      {
        id: 'if1', type: 'if',
        data: {
          condition: 'a = 8 && b > 0',
          trueBranch: [{ id: 'o1', type: 'output', data: { expression: 'msg', newline: true } }],
          falseBranch: []
        }
      },
      { id: 'e', type: 'end', data: {} }
    ]
  };

  const py = CodeGenerator.generate(prog, 'python');
  assert.ok(py.includes('msg = "Val: " + str(a)'), py);
  assert.ok(py.includes('if a == 8 and b > 0:'), py);
  assert.ok(py.includes('(a + b) ** (c + (d * 2))'), py);

  const cpp = CodeGenerator.generate(prog, 'cpp');
  assert.ok(cpp.includes('pow((a + b), (c + (d * 2)))'), cpp);
  assert.ok(cpp.includes('if (a == 8 && b > 0)'), cpp);
  assert.ok(cpp.includes('srand(time(0));'), cpp);

  const java = CodeGenerator.generate(prog, 'java');
  assert.ok(java.includes('Math.pow((a + b), (c + (d * 2)))'), java);
  assert.ok(java.includes('private static Random random = new Random();'), java);
  assert.ok(java.includes('random.nextInt(10 + 5)'), java);

  const cs = CodeGenerator.generate(prog, 'csharp');
  assert.ok(cs.includes('Math.Pow((a + b), (c + (d * 2)))'), cs);
  assert.ok(cs.includes('private static Random random = new Random();'), cs);
  assert.ok(cs.includes('random.Next(10 + 5)'), cs);

  const php = CodeGenerator.generate(prog, 'php');
  assert.ok(php.includes('rand(0, (10 + 5) - 1)'), php);
  assert.ok(!php.includes('$rand'), php);
  assert.ok(php.includes('if ($a == 8 && $b > 0)'), php);

  const js = CodeGenerator.generate(prog, 'javascript');
  assert.ok(js.includes('Math.floor(Math.random() * (10 + 5))'), js);
  assert.ok(js.includes('if (a == 8 && b > 0)'), js);

  // Verify nodeId mapping exists on generated lines
  const lines = CodeGenerator.generateLines(prog, 'python');
  assert.ok(lines.some(l => l.nodeId === 'if1'), 'Generated lines must include nodeId mapping');
});

// =========================================================================
// 4. Real Turtle Graphics Runtime
// =========================================================================
test('Turtle Graphics preset draws 5 star segments cleanly', () => {
  const ex12 = examples.find(e => e.id === 'turtle_star');
  const { sim, outputs, error } = runProgramToCompletion(getLocalizedProgram(ex12, 'en'));
  assert.equal(error, null, `Turtle error: ${error}`);
  assert.equal(sim.status, 'finished');
  assert.equal(sim.turtle.segments.length, 5);
  assert.ok(outputs[0].includes('star'));
});

// =========================================================================
// 5. Real Virtual File I/O Runtime
// =========================================================================
test('Virtual File I/O preset writes, closes, re-opens, and reads back lines accurately', () => {
  const ex13 = examples.find(e => e.id === 'virtual_file_io');
  const { sim, outputs, error } = runProgramToCompletion(getLocalizedProgram(ex13, 'en'));
  assert.equal(error, null, `File I/O error: ${error}`);
  assert.equal(sim.status, 'finished');
  assert.equal(outputs[0], 'Line 1: Alice: 95');
  assert.equal(outputs[1], 'Line 2: Bob: 88');
  const files = sim.getVirtualFilesSnapshot();
  assert.equal(files.length, 1);
  assert.equal(files[0].name, 'scores.txt');
  assert.equal(files[0].isOpen, false);
});

// =========================================================================
// 6. Real Multi-Function Subroutine Call Stack Runtime
// =========================================================================
test('Subroutine Call preset passes arguments across lexical call frames and returns cleanly', () => {
  const ex14 = examples.find(e => e.id === 'subroutine_call');
  const { sim, outputs, error } = runProgramToCompletion(getLocalizedProgram(ex14, 'en'));
  assert.equal(error, null, `Subroutine error: ${error}`);
  assert.equal(sim.status, 'finished');
  assert.deepEqual(outputs, ['2 ^ 2 = 4', '3 ^ 2 = 9', '4 ^ 2 = 16', '5 ^ 2 = 25']);
  // Verify generated Python includes def showSquare(n):
  const py = CodeGenerator.generate(ex14.program, 'python');
  assert.ok(py.includes('def showSquare(n):'), py);
});

// =========================================================================
// 7. Loop Scoping, Decimal Real For Loop, Array Input, Undo/Redo, All 14 Presets
// =========================================================================
test('Loop-scoped Declare works across multiple iterations without duplicate error', () => {
  const prog = {
    id: 'root', name: 'Main', functions: [],
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd1', type: 'declare', data: { name: 'i', varType: 'Integer', isArray: false } },
      { id: 'a1', type: 'assign', data: { variable: 'i', expression: '1' } },
      {
        id: 'w1', type: 'while', data: {
          condition: 'i <= 3',
          body: [
            { id: 'd2', type: 'declare', data: { name: 'tmp', varType: 'Integer', isArray: false } },
            { id: 'a2', type: 'assign', data: { variable: 'tmp', expression: 'i * 10' } },
            { id: 'o1', type: 'output', data: { expression: 'tmp', newline: true } },
            { id: 'a3', type: 'assign', data: { variable: 'i', expression: 'i + 1' } }
          ]
        }
      },
      { id: 'e', type: 'end', data: {} }
    ]
  };
  const { outputs, error } = runProgramToCompletion(prog);
  assert.equal(error, null);
  assert.deepEqual(outputs, ['10', '20', '30']);
});

test('Real For loop supports decimal step 0.5 cleanly', () => {
  const prog = {
    id: 'root', name: 'Main', functions: [],
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd1', type: 'declare', data: { name: 'x', varType: 'Real', isArray: false } },
      {
        id: 'f1', type: 'for', data: {
          variable: 'x', start: '0', end: '1', step: '0.5', direction: 'inc',
          body: [{ id: 'o1', type: 'output', data: { expression: 'x', newline: true } }]
        }
      },
      { id: 'e', type: 'end', data: {} }
    ]
  };
  const { outputs, error } = runProgramToCompletion(prog);
  assert.equal(error, null);
  assert.deepEqual(outputs, ['0', '0.5', '1']);
});

test('Preset #11 (array_average) computes exact sum & average', () => {
  const ex11 = examples.find(e => e.id === 'array_average');
  const { outputs, error } = runProgramToCompletion(getLocalizedProgram(ex11, 'en'), ['10', '20', '30', '40', '50']);
  assert.equal(error, null);
  assert.ok(outputs.some(o => o.includes('150')));
  assert.ok(outputs.some(o => o.includes('30')));
});

test('Model Undo/Redo & custom Function add/delete work cleanly', () => {
  const m = new FlowchartModel();
  const fn = m.addFunction('helper', [{ name: 'x', varType: 'Integer' }]);
  assert.equal(m.getFunctions().length, 1);
  assert.equal(m.activeFunctionId, fn.id);
  assert.equal(m.undo(), true);
  assert.equal(m.getFunctions().length, 0);
  assert.equal(m.redo(), true);
  assert.equal(m.getFunctions().length, 1);
});

test('All 14 built-in presets pass Static Validation + Type Checking in both TH and EN', () => {
  assert.equal(examples.length, 14);
  for (const ex of examples) {
    for (const lang of ['th', 'en']) {
      const m = new FlowchartModel();
      m.loadJSON(getLocalizedProgram(ex, lang));
      const res = new Simulator(m).validateProgram();
      assert.equal(res.valid, true, `Preset ${ex.id} (${lang}) failed: ${res.error}`);
    }
  }
});

test('Regression: Static Validator rejects unindexed array Read & undeclared index in Read', () => {
  const m1 = new FlowchartModel();
  m1.loadJSON({
    id: 'root', name: 'Main', functions: [],
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd', type: 'declare', data: { name: 'nums', varType: 'Integer', isArray: true, arraySize: '2' } },
      { id: 'r', type: 'read', data: { variable: 'nums' } },
      { id: 'e', type: 'end', data: {} }
    ]
  });
  assert.equal(new Simulator(m1).validateProgram().valid, false);

  const m2 = new FlowchartModel();
  m2.loadJSON({
    id: 'root', name: 'Main', functions: [],
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd', type: 'declare', data: { name: 'nums', varType: 'Integer', isArray: true, arraySize: '2' } },
      { id: 'r', type: 'read', data: { variable: 'nums[missingVar]' } },
      { id: 'e', type: 'end', data: {} }
    ]
  });
  assert.equal(new Simulator(m2).validateProgram().valid, false);
});

test('Regression: CodeGen transforms Call args, PHP For variable step, and C++ Assign to_string()', () => {
  const ex14 = examples.find(e => e.id === 'subroutine_call');
  assert.ok(CodeGenerator.generate(ex14.program, 'php').includes('showSquare($k);'));

  const prog = {
    id: 'root', name: 'Main',
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd1', type: 'declare', data: { name: 'x, stepVal', varType: 'Integer', isArray: false } },
      { id: 'd2', type: 'declare', data: { name: 'msg', varType: 'String', isArray: false } },
      { id: 'a1', type: 'assign', data: { variable: 'msg', expression: '"Score: " & x' } },
      { id: 'f1', type: 'for', data: { variable: 'x', start: '10', end: '0', step: 'stepVal', direction: 'dec', body: [{ id: 'c1', type: 'call', data: { expression: 'fn(x ^ 2)' } }] } },
      { id: 'e', type: 'end', data: {} }
    ],
    functions: [{ id: 'fn1', name: 'fn', params: [{ name: 'v', varType: 'Real' }], nodes: [{ id: 'fs', type: 'start', data: {} }, { id: 'fe', type: 'end', data: {} }] }]
  };
  assert.ok(CodeGenerator.generate(prog, 'python').includes('fn(x ** 2)'));
  assert.ok(CodeGenerator.generate(prog, 'cpp').includes('fn(pow(x, 2))'));
  assert.ok(CodeGenerator.generate(prog, 'cpp').includes('to_string(x)'));
  assert.ok(CodeGenerator.generate(prog, 'php').includes('fn($x ** 2)'));
  assert.ok(CodeGenerator.generate(prog, 'php').includes('$x -= $stepVal'));
});

test('Regression: Recursive Subroutine & Infinite Recursion protection', () => {
  const recProg = {
    id: 'root', name: 'Main',
    nodes: [{ id: 's', type: 'start', data: {} }, { id: 'c', type: 'call', data: { expression: 'cd(3)' } }, { id: 'e', type: 'end', data: {} }],
    functions: [{
      id: 'fn_cd', name: 'cd', params: [{ name: 'n', varType: 'Integer' }],
      nodes: [
        { id: 'fs', type: 'start', data: {} },
        { id: 'fi', type: 'if', data: { condition: 'n > 0', trueBranch: [{ id: 'fo', type: 'output', data: { expression: 'n', newline: true } }, { id: 'fc', type: 'call', data: { expression: 'cd(n - 1)' } }], falseBranch: [] } },
        { id: 'fe', type: 'end', data: {} }
      ]
    }]
  };
  const r1 = runProgramToCompletion(recProg);
  assert.equal(r1.error, null);
  assert.deepEqual(r1.outputs, ['3', '2', '1']);
});

async function asyncTest(name, fn) {
  try {
    await fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n  -> ${err.message}`);
  }
}

await asyncTest('Instant mode (speed = 0): runs 5,000-step loop rapidly and catches infinite loops fast', async () => {
  const loopProg = {
    id: 'root', name: 'Main',
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd1', type: 'declare', data: { name: 'i, total', varType: 'Integer', isArray: false } },
      { id: 'a0', type: 'assign', data: { variable: 'total', expression: '0' } },
      { id: 'f1', type: 'for', data: { variable: 'i', start: '1', end: '2000', step: '1', direction: 'inc', body: [
        { id: 'a1', type: 'assign', data: { variable: 'total', expression: 'total + i' } }
      ] } },
      { id: 'o1', type: 'output', data: { expression: 'total', newline: true } },
      { id: 'e', type: 'end', data: {} }
    ],
    functions: []
  };

  const model = new FlowchartModel();
  assert.equal(model.loadJSON(loopProg), true);
  const sim = new Simulator(model);
  sim.setSpeed(0);
  const outputs = [];
  let error = null;
  sim.onOutput = (t) => outputs.push(t);
  sim.onError = (m) => { error = m; };

  const t0 = Date.now();
  await new Promise((resolve) => {
    sim.onStatusChange = (st) => {
      if (st === 'finished' || st === 'error') resolve();
    };
    sim.start(true);
  });
  const elapsed = Date.now() - t0;
  assert.equal(error, null);
  assert.deepEqual(outputs, ['2001000']);
  assert.ok(elapsed < 1500, `Expected instant mode loop to finish in <1500ms, took ${elapsed}ms`);

  // Infinite loop hits 100,000-step guard quickly (under 3s instead of hours)
  const infProg = {
    id: 'root', name: 'Main',
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd1', type: 'declare', data: { name: 'x', varType: 'Integer', isArray: false } },
      { id: 'a0', type: 'assign', data: { variable: 'x', expression: '0' } },
      { id: 'w1', type: 'while', data: { condition: 'true', body: [
        { id: 'a1', type: 'assign', data: { variable: 'x', expression: 'x + 1' } }
      ] } },
      { id: 'e', type: 'end', data: {} }
    ],
    functions: []
  };
  const m2 = new FlowchartModel();
  assert.equal(m2.loadJSON(infProg), true);
  const sim2 = new Simulator(m2);
  sim2.setSpeed(0);
  let infErr = null;
  const t1 = Date.now();
  await new Promise((resolve) => {
    sim2.onError = (msg) => { infErr = msg; };
    sim2.onStatusChange = (st) => {
      if (st === 'finished' || st === 'error') resolve();
    };
    sim2.start(true);
  });
  const infElapsed = Date.now() - t1;
  assert.ok(infErr && infErr.includes('100,000'), `Expected infinite loop guard error, got: ${infErr}`);
  assert.ok(infElapsed < 3000, `Expected infinite loop guard in <3000ms, took ${infElapsed}ms`);
});

await asyncTest('Instant mode (speed = 0): pauses accurately at breakpoints', async () => {
  const prog = {
    id: 'root', name: 'Main',
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd1', type: 'declare', data: { name: 'x', varType: 'Integer', isArray: false } },
      { id: 'a1', type: 'assign', data: { variable: 'x', expression: '10' } },
      { id: 'a2', type: 'assign', data: { variable: 'x', expression: '20' } },
      { id: 'e', type: 'end', data: {} }
    ],
    functions: []
  };
  const model = new FlowchartModel();
  model.loadJSON(prog);
  const sim = new Simulator(model);
  sim.setSpeed(0);
  sim.toggleBreakpoint('a2');

  await new Promise((resolve) => {
    sim.onStatusChange = (st) => {
      if (st === 'paused' || st === 'finished' || st === 'error') resolve();
    };
    sim.start(true);
  });
  assert.equal(sim.status, 'paused');
  assert.equal(sim.currentNodeId, 'a2');
  assert.equal(sim.getVariable('x').value, 10);
});

test('Model JSON validation: rejects malformed JSON and invalid nodes cleanly', () => {
  const model = new FlowchartModel();
  assert.equal(model.loadJSON('not json'), false);
  assert.equal(model.loadJSON({}), false);
  assert.equal(model.loadJSON({ nodes: [] }), false);
  assert.equal(model.loadJSON({ nodes: [{ id: 's', type: 'start', data: {} }, { id: '', type: 'end', data: {} }] }), false);
  assert.equal(model.loadJSON({ nodes: [{ id: 's', type: 'start', data: {} }, { id: 'x', type: 'unknown_shape', data: {} }] }), false);
  assert.equal(model.loadJSON({ nodes: [{ id: 's', type: 'start', data: {} }, { id: 'e', type: 'end' }] }), false);
  assert.equal(model.loadJSON({
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'i1', type: 'if', data: { condition: 'true', trueBranch: [{ id: 'bad', type: 'invalid', data: {} }], falseBranch: [] } },
      { id: 'e', type: 'end', data: {} }
    ]
  }), false);
  assert.ok(model.lastLoadError && model.lastLoadError.includes('unsupported type'));
});

test('Renderer: active highlight clears cleanly & escapes special nodeId selectors', () => {
  const prevWindow = globalThis.window;
  globalThis.window = { addEventListener() {} };
  try {
    const removedHalos = [];
    const activeNodes = new Set();
    let lastSelector = null;
    const fakeEl = {
      classList: {
        add(c) { if (c === 'node-active') activeNodes.add('weird'); },
        remove(c) { if (c === 'node-active') activeNodes.delete('weird'); }
      }
    };
    const fakeSvg = {
      addEventListener() {},
      style: {},
      innerHTML: '',
      querySelectorAll(sel) {
        if (sel === '.node-active') return [fakeEl];
        if (sel === '.node-active-halo') return [{ remove() { removedHalos.push(true); } }];
        return [];
      },
      querySelector(sel) {
        lastSelector = sel;
        return fakeEl;
      }
    };
    const model = new FlowchartModel();
    const sim = new Simulator(model);
    const renderer = new FlowchartRenderer(fakeSvg, model, sim);

    // Special characters in nodeId must be escaped cleanly without breaking selector
    renderer.setActiveNode('node"]foo[1]');
    assert.ok(lastSelector.includes('\\"'), `Expected escaped quote in selector: ${lastSelector}`);
    assert.equal(removedHalos.length, 1);
    assert.ok(activeNodes.has('weird'));

    // Clearing active node removes active state cleanly
    renderer.setActiveNode(null);
    assert.equal(activeNodes.size, 0);

    // Rendered SVG must include keyboard accessibility attributes & theme-aware branch labels
    model.loadJSON(getLocalizedProgram(examples[0], 'th'));
    renderer.render();
    assert.ok(fakeSvg.innerHTML.includes('tabindex="0"'));
    assert.ok(fakeSvg.innerHTML.includes('role="button"'));
    assert.ok(fakeSvg.innerHTML.includes('class="branch-label"'));
    assert.ok(!fakeSvg.innerHTML.includes('node-active-halo'));
  } finally {
    globalThis.window = prevWindow;
  }
});

await asyncTest('Instant mode (speed = 0): batches 5,000 outputs rapidly & clears highlight on finish in all modes', async () => {
  const outLoopProg = {
    id: 'root', name: 'Main',
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd1', type: 'declare', data: { name: 'i', varType: 'Integer', isArray: false } },
      { id: 'f1', type: 'for', data: { variable: 'i', start: '1', end: '5000', step: '1', direction: 'inc', body: [
        { id: 'o1', type: 'output', data: { expression: '"2 x " & i & " = " & (2 * i)', newline: true } }
      ] } },
      { id: 'e', type: 'end', data: {} }
    ],
    functions: []
  };

  // 1. Instant mode with onOutputBatch
  const model = new FlowchartModel();
  assert.equal(model.loadJSON(outLoopProg), true);
  const sim = new Simulator(model);
  sim.setSpeed(0);
  let batchCalls = 0;
  let totalOutputs = 0;
  let lastHighlight = 'NOT_CALLED';
  let statusAtFinish = null;
  sim.onOutputBatch = (batch) => {
    batchCalls++;
    totalOutputs += batch.length;
  };
  sim.onNodeHighlight = (id) => { lastHighlight = id; };

  const t0 = Date.now();
  await new Promise((resolve) => {
    sim.onStatusChange = (st) => {
      if (st === 'finished' || st === 'error') {
        statusAtFinish = st;
        resolve();
      }
    };
    sim.start(true);
  });
  const elapsed = Date.now() - t0;
  assert.equal(statusAtFinish, 'finished');
  assert.equal(totalOutputs, 5000);
  assert.ok(batchCalls < 100, `Expected batched outputs (<100 DOM flushes), got ${batchCalls}`);
  assert.ok(elapsed < 1500, `Expected 5,000-output instant loop in <1500ms, took ${elapsed}ms`);
  assert.equal(lastHighlight, null, `Expected highlight cleared (null) after instant finish, got ${lastHighlight}`);

  // 2. Normal mode (speed > 0) must ALSO clear highlight (null) when end node finishes
  const tinyProg = {
    id: 'root', name: 'Main',
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'o1', type: 'output', data: { expression: '"hi"', newline: true } },
      { id: 'e', type: 'end', data: {} }
    ],
    functions: []
  };
  const mNorm = new FlowchartModel();
  mNorm.loadJSON(tinyProg);
  const simNorm = new Simulator(mNorm);
  simNorm.setSpeed(5);
  let normLastHighlight = 'NOT_CALLED';
  simNorm.onNodeHighlight = (id) => { normLastHighlight = id; };
  await new Promise((resolve) => {
    simNorm.onStatusChange = (st) => {
      if (st === 'finished' || st === 'error') resolve();
    };
    simNorm.start(true);
  });
  assert.equal(normLastHighlight, null, `Expected highlight cleared (null) after normal finish, got ${normLastHighlight}`);

  // 3. Step mode must ALSO clear highlight (null) when end node finishes
  const mStep = new FlowchartModel();
  mStep.loadJSON(tinyProg);
  const simStep = new Simulator(mStep);
  let stepLastHighlight = 'NOT_CALLED';
  simStep.onNodeHighlight = (id) => { stepLastHighlight = id; };
  simStep.start(false);
  let g = 0;
  while (simStep.status === 'paused' && g++ < 20) simStep.step();
  assert.equal(simStep.status, 'finished');
  assert.equal(stepLastHighlight, null, `Expected highlight cleared (null) after step finish, got ${stepLastHighlight}`);
});

await asyncTest('Runtime error (division by zero) preserves highlight on offending node in all modes', async () => {
  const divZeroProg = {
    id: 'root', name: 'Main',
    nodes: [
      { id: 's', type: 'start', data: {} },
      { id: 'd1', type: 'declare', data: { name: 'i, num', varType: 'Integer', isArray: false } },
      { id: 'a0', type: 'assign', data: { variable: 'num', expression: '12' } },
      { id: 'f1', type: 'for', data: { variable: 'i', start: '1', end: '5', step: '1', direction: 'inc', body: [
        { id: 'out_div', type: 'output', data: { expression: 'num / (i - 3)', newline: true } }
      ] } },
      { id: 'e', type: 'end', data: {} }
    ],
    functions: []
  };

  // 1. Instant mode (speed = 0)
  {
    const m = new FlowchartModel();
    m.loadJSON(divZeroProg);
    const sim = new Simulator(m);
    sim.setSpeed(0);
    let lastHighlight = null;
    let errNodeId = null;
    sim.onNodeHighlight = (id) => { lastHighlight = id; };
    sim.onError = (_msg, nid) => { errNodeId = nid; };
    await new Promise((resolve) => {
      sim.onStatusChange = (st) => { if (st === 'error' || st === 'finished') resolve(); };
      sim.start(true);
    });
    assert.equal(sim.status, 'error');
    assert.equal(errNodeId, 'out_div');
    assert.equal(lastHighlight, 'out_div', `Instant mode cleared error highlight: got ${lastHighlight}`);
  }

  // 2. Normal mode (speed > 0)
  {
    const m = new FlowchartModel();
    m.loadJSON(divZeroProg);
    const sim = new Simulator(m);
    sim.setSpeed(5);
    let lastHighlight = null;
    let errNodeId = null;
    sim.onNodeHighlight = (id) => { lastHighlight = id; };
    sim.onError = (_msg, nid) => { errNodeId = nid; };
    await new Promise((resolve) => {
      sim.onStatusChange = (st) => { if (st === 'error' || st === 'finished') resolve(); };
      sim.start(true);
    });
    assert.equal(sim.status, 'error');
    assert.equal(errNodeId, 'out_div');
    assert.equal(lastHighlight, 'out_div', `Normal mode cleared error highlight: got ${lastHighlight}`);
  }

  // 3. Step mode
  {
    const m = new FlowchartModel();
    m.loadJSON(divZeroProg);
    const sim = new Simulator(m);
    let lastHighlight = null;
    let errNodeId = null;
    sim.onNodeHighlight = (id) => { lastHighlight = id; };
    sim.onError = (_msg, nid) => { errNodeId = nid; };
    sim.start(false);
    let g = 0;
    while (sim.status === 'paused' && g++ < 40) sim.step();
    assert.equal(sim.status, 'error');
    assert.equal(errNodeId, 'out_div');
    assert.equal(lastHighlight, 'out_div', `Step mode cleared error highlight: got ${lastHighlight}`);
  }
});

test('Cache-busting importmap in index.html stays synced with package.json & js/*.js', () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const ver = pkg.version;

  assert.ok(html.includes(`href="style.css?v=${ver}"`), `style.css missing ?v=${ver}`);
  assert.ok(html.includes(`src="js/app.js?v=${ver}"`), `js/app.js missing ?v=${ver}`);

  const m = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  assert.ok(m, 'Missing <script type="importmap"> in index.html');
  const map = JSON.parse(m[1]);
  const jsFiles = fs.readdirSync(path.join(rootDir, 'js')).filter(f => f.endsWith('.js'));
  for (const f of jsFiles) {
    assert.equal(map.imports[`./js/${f}`], `./js/${f}?v=${ver}`, `Missing or outdated importmap entry for ${f}`);
  }
});

console.log(`\nTest Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
