// CI smoke test: validate triage trees and the keyword classifier.
// Run from repo root or any cwd; paths are resolved from this file's location.

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');
const treesDir = path.join(root, 'shared/triage-trees');

let failures = 0;

// 1. Validate every triage tree: parseable, has start, no dangling pointers.
const files = readdirSync(treesDir).filter((f) => f.endsWith('.json'));
if (files.length < 13) {
  console.error(`FAIL: expected >=13 triage trees, found ${files.length}`);
  failures++;
}
for (const f of files) {
  try {
    const tree = JSON.parse(readFileSync(path.join(treesDir, f), 'utf8'));
    if (!tree.start || !tree.nodes || !tree.nodes[tree.start]) {
      throw new Error('missing start/nodes');
    }
    for (const [id, node] of Object.entries(tree.nodes)) {
      const nexts = [];
      if (node.yes?.next) nexts.push(node.yes.next);
      if (node.no?.next) nexts.push(node.no.next);
      if (Array.isArray(node.options)) node.options.forEach((o) => o.next && nexts.push(o.next));
      for (const n of nexts) {
        if (!tree.nodes[n]) throw new Error(`dangling pointer ${id} -> ${n}`);
      }
    }
  } catch (e) {
    console.error(`FAIL: ${f}: ${e.message}`);
    failures++;
  }
}

// 2. Classifier smoke tests: critical phrases must escalate to RED.
const { classifyInput } = await import(path.join(root, 'api/src/services/triageEngine.js'));
const redCases = [
  'my friend is choking and cannot speak',
  'he is not breathing',
  'severe bleeding from the leg',
  'her face is drooping, possible stroke',
  'snake bit my arm',
  'allergic reaction with swollen throat',
];
for (const c of redCases) {
  const r = classifyInput(c);
  if (r.severity !== 'red') {
    console.error(`FAIL: expected RED for "${c}", got ${r.severity}`);
    failures++;
  }
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log(`OK: ${files.length} triage trees + ${redCases.length} classifier cases passed.`);
