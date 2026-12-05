/**
 * Test Suite for Flowgorithm Web Simulator
 * Tests Model, Evaluator, Simulator, Code Generator, and Preset Programs.
 */

import { FlowchartModel } from './js/model.js';
import { Evaluator } from './js/evaluator.js';
import { Simulator } from './js/simulator.js';
import { CodeGenerator } from './js/codegen.js';
import { examples } from './js/examples.js';

console.log('--- Starting Flowchart Simulator Tests ---');

// 1. Test Evaluator
console.log('\n[1] Testing Evaluator:');
const env = {
  x: { type: 'Integer', value: 10, isArray: false },
  y: { type: 'Integer', value: 3, isArray: false },
  pi: { type: 'Real', value: 3.14159, isArray: false },
  str: { type: 'String', value: 'Flowgorithm', isArray: false },
  arr: { type: 'Integer', isArray: true, arrayData: [100, 200, 300] }
};

const evaluator = new Evaluator((name) => env[name] || null);

function assert(actual, expected, testName) {
  if (actual === expected || (typeof actual === 'number' && Math.abs(actual - expected) < 1e-4)) {
    console.log(`  ✓ ${testName}: ${actual}`);
  } else {
    console.error(`  ✗ ${testName} FAILED: Expected ${expected}, got ${actual}`);
    process.exit(1);
  }
}

assert(evaluator.evaluate('x + y'), 13, 'Arithmetic addition (x + y)');
assert(evaluator.evaluate('x - y'), 7, 'Arithmetic subtraction (x - y)');
assert(evaluator.evaluate('x * y'), 30, 'Arithmetic multiplication (x * y)');
assert(evaluator.evaluate('x % y'), 1, 'Arithmetic modulo (x % y)');
assert(evaluator.evaluate('2 ^ 3'), 8, 'Power operator (2 ^ 3)');
assert(evaluator.evaluate('x > y'), true, 'Relational >');
assert(evaluator.evaluate('x == 10 && y == 3'), true, 'Logical AND');
assert(evaluator.evaluate('x == 5 || y == 3'), true, 'Logical OR');
assert(evaluator.evaluate('!false'), true, 'Logical NOT');
assert(evaluator.evaluate('"Hello " & "World"'), 'Hello World', 'String concat (&)');
assert(evaluator.evaluate('sqrt(16)'), 4, 'Built-in sqrt(16)');
assert(evaluator.evaluate('abs(-42)'), 42, 'Built-in abs(-42)');
assert(evaluator.evaluate('min(10, 5)'), 5, 'Built-in min(10, 5)');
assert(evaluator.evaluate('max(10, 5)'), 10, 'Built-in max(10, 5)');
assert(evaluator.evaluate('arr[1]'), 200, 'Array indexing arr[1]');

// 2. Test Model Creation & Tree Operations
console.log('\n[2] Testing Flowchart Model:');
const model = new FlowchartModel();
assert(model.program.nodes.length, 2, 'Default program has 2 nodes (Start, End)');

const decNode = FlowchartModel.createNode('declare', { name: 'counter', varType: 'Integer' });
model.insertAt({ targetId: model.program.nodes[0].id, location: 'after' }, decNode);
assert(model.program.nodes.length, 3, 'Node inserted after Start');
assert(model.program.nodes[1].data.name, 'counter', 'Inserted node matches data');

// 3. Test Simulation Engine on Factorial Algorithm
console.log('\n[3] Testing Simulator Execution on Factorial Algorithm:');
const factorialExample = examples.find(e => e.id === 'factorial');
const simModel = new FlowchartModel();
simModel.loadJSON(factorialExample.program);

const sim = new Simulator(simModel);
sim.setSpeed(0); // instant

let outputCaptured = [];
sim.onOutput = (text) => outputCaptured.push(text);
sim.onInputRequest = (varName, prompt, resolve) => {
  // Simulate user typing '5' for 5!
  resolve('5');
};

let steps = 0;
sim.start(false); // stepping mode

while (sim.status !== 'finished' && sim.status !== 'error' && steps < 1000) {
  sim.step();
  steps++;
}

assert(sim.variables['fact'].value, 120, 'Factorial 5! calculated correctly = 120');
console.log(`  Captured Outputs: ${outputCaptured.join(' | ')}`);

// 4. Test Code Generator
console.log('\n[4] Testing Code Generator:');
const pyCode = CodeGenerator.generate(factorialExample.program, 'python');
assert(pyCode.includes('def main():'), true, 'Python generator outputs main function');
assert(pyCode.includes('fact = 1'), true, 'Python code contains fact = 1');

const jsCode = CodeGenerator.generate(factorialExample.program, 'javascript');
assert(jsCode.includes('async function main()'), true, 'JavaScript generator outputs main function');

const cppCode = CodeGenerator.generate(factorialExample.program, 'cpp');
assert(cppCode.includes('#include <iostream>'), true, 'C++ generator includes iostream');

const javaCode = CodeGenerator.generate(factorialExample.program, 'java');
assert(javaCode.includes('public class Main'), true, 'Java generator outputs class Main');

const csCode = CodeGenerator.generate(factorialExample.program, 'csharp');
assert(csCode.includes('class Program'), true, 'C# generator outputs Program class');

const pseudoCode = CodeGenerator.generate(factorialExample.program, 'pseudocode');
assert(pseudoCode.includes('Function Main'), true, 'Pseudocode generator outputs Function Main');

console.log('\n[5] Verifying all 9 preset examples:');
for (const ex of examples) {
  const m = new FlowchartModel();
  const ok = m.loadJSON(ex.program);
  assert(ok, true, `Loaded preset: ${ex.titleTh}`);
}

console.log('\n✨ ALL TESTS PASSED SUCCESSFULLY! ✨');
