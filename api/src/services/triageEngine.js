// ============================================================================
// Layer 1 (rule-based triage) + Layer 2 (decision-tree loader).
// Runs BEFORE the LLM. Deterministic keyword classification so that
// life-threatening situations are caught even if the LLM is unavailable.
// ============================================================================

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Triage trees are shared and mounted at /app/shared in the container.
const TREES_DIR = path.resolve(__dirname, '../../shared/triage-trees');

// --- Emergency type detection keywords -------------------------------------
// Order matters: more specific / more dangerous types are checked first.
const EMERGENCY_KEYWORDS = {
  cpr: ['not breathing', 'no pulse', 'cardiac arrest', 'unconscious', 'not responding', 'collapsed', 'no breathing'],
  heart_attack: ['heart attack', 'chest pain', 'chest tightness', 'pain in arm', 'crushing chest'],
  stroke: ['stroke', 'face drooping', 'slurred speech', 'one side weak', 'arm weakness', 'face droop'],
  choking: ['choking', 'cannot breathe', "can't breathe", 'something stuck', 'food stuck', 'blocked airway'],
  bleeding: ['bleeding', 'blood loss', 'cut deep', 'wound', 'hemorrhage', 'spurting blood'],
  allergic_reaction: ['allergic', 'anaphylaxis', 'swelling throat', 'swollen tongue', 'bee sting', 'hives', 'epipen'],
  seizure: ['seizure', 'convulsion', 'fitting', 'shaking uncontrollably', 'epilep'],
  drowning: ['drowning', 'drowned', 'underwater', 'pulled from water'],
  snake_bite: ['snake bite', 'snakebite', 'bitten by snake', 'snake bit'],
  poisoning: ['poison', 'swallowed chemical', 'overdose', 'ingested', 'toxic'],
  burns: ['burn', 'burnt', 'scalded', 'scald', 'fire injury'],
  heat_stroke: ['heat stroke', 'heatstroke', 'overheated', 'heat exhaustion', 'too hot collapse'],
  fracture: ['fracture', 'broken bone', 'broke', 'bone sticking', 'dislocated', 'sprain'],
};

// --- RED (critical, life-threatening) keywords -----------------------------
const RED_KEYWORDS = [
  'not breathing', 'no breathing', 'unconscious', 'not responding', 'no pulse',
  'cardiac arrest', 'choking', "can't breathe", 'cannot breathe', 'severe bleeding',
  'spurting blood', 'heart attack', 'stroke', 'seizure', 'anaphylaxis',
  'swelling throat', 'swollen throat', 'swelling tongue', 'swollen tongue',
  'difficulty breathing', 'trouble breathing', 'struggling to breathe',
  'drowning', 'snake bite', 'snakebite', 'snake bit', 'poisoned', 'overdose',
  'collapsed', 'turning blue', 'not waking', 'not waking up',
];

// --- YELLOW (urgent) keywords ----------------------------------------------
const YELLOW_KEYWORDS = [
  'bleeding', 'burn', 'fracture', 'broken bone', 'allergic', 'chest pain',
  'deep cut', 'dizzy', 'vomiting', 'high fever', 'dehydrated', 'sprain',
  'heat exhaustion', 'difficulty', 'pain',
];

/**
 * Classify free-text user input into an emergency type and severity.
 * @param {string} text
 * @returns {{emergencyType: string, severity: 'green'|'yellow'|'red', forceEmergencyCTA: boolean, matchedKeywords: string[]}}
 */
export function classifyInput(text) {
  const lower = (text || '').toLowerCase();
  const matchedKeywords = [];

  // 1. Detect emergency type (first match wins by priority order above)
  let emergencyType = 'unknown';
  for (const [type, keywords] of Object.entries(EMERGENCY_KEYWORDS)) {
    const hit = keywords.find((kw) => lower.includes(kw));
    if (hit) {
      emergencyType = type;
      matchedKeywords.push(hit);
      break;
    }
  }

  // 2. Determine severity
  let severity = 'green';
  let forceEmergencyCTA = false;

  const redHit = RED_KEYWORDS.find((kw) => lower.includes(kw));
  if (redHit) {
    severity = 'red';
    forceEmergencyCTA = true;
    matchedKeywords.push(redHit);
  } else {
    const yellowHit = YELLOW_KEYWORDS.find((kw) => lower.includes(kw));
    if (yellowHit) {
      severity = 'yellow';
      matchedKeywords.push(yellowHit);
    }
  }

  // 3. Some emergency types are inherently critical regardless of phrasing
  const ALWAYS_RED_TYPES = ['cpr', 'heart_attack', 'stroke', 'drowning', 'snake_bite'];
  if (ALWAYS_RED_TYPES.includes(emergencyType)) {
    severity = 'red';
    forceEmergencyCTA = true;
  }

  return { emergencyType, severity, forceEmergencyCTA, matchedKeywords };
}

// --- Decision tree loading (Layer 2) ---------------------------------------
const treeCache = new Map();

export async function loadTriageTree(emergencyType) {
  if (treeCache.has(emergencyType)) return treeCache.get(emergencyType);
  try {
    const filePath = path.join(TREES_DIR, `${emergencyType}.json`);
    const raw = await readFile(filePath, 'utf-8');
    const tree = JSON.parse(raw);
    treeCache.set(emergencyType, tree);
    return tree;
  } catch (err) {
    console.warn(`[triage] No decision tree for "${emergencyType}": ${err.message}`);
    return null;
  }
}

/**
 * Given a tree, the current node id, and a yes/no/answer, resolve the next node.
 * @returns {{ nodeId: string, node: object } | null}
 */
export function resolveNextNode(tree, currentNodeId, answer) {
  if (!tree) return null;
  const startId = tree.start;
  const nodeId = currentNodeId || startId;
  const node = tree.nodes?.[nodeId];
  if (!node) return null;

  // If this node is a terminal step (no branches), there is no "next".
  if (!node.options && !node.yes && !node.no) {
    return { nodeId, node };
  }

  // Normalize answer
  const a = (answer || '').toLowerCase().trim();

  // Support both {yes,no} shorthand and {options:[{value,next}]} form
  let nextId = null;
  if (node.yes || node.no) {
    if (['yes', 'y', 'true', 'haan'].includes(a)) nextId = node.yes?.next;
    else if (['no', 'n', 'false', 'nahi'].includes(a)) nextId = node.no?.next;
  } else if (Array.isArray(node.options)) {
    const opt = node.options.find((o) => o.value.toLowerCase() === a || o.label?.toLowerCase() === a);
    nextId = opt?.next;
  }

  if (!nextId) return { nodeId, node }; // stay on current node if unresolved
  return { nodeId: nextId, node: tree.nodes[nextId] };
}
