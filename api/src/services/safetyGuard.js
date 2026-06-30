// ============================================================================
// Layers 4-6 of the safety architecture:
//   - Output validation (block diagnosis / dosage / dismissive language)
//   - Emergency CTA injection for RED/YELLOW severity
//   - Disclaimer footer on every response
//   - Audit logging hook
// ============================================================================

import { query } from '../db/pool.js';
import { PRIMARY_CTA_NUMBERS } from '../data/emergencyNumbers.js';

const STANDARD_DISCLAIMER =
  'This is first-aid guidance only, not medical diagnosis. ' +
  'If in doubt, call emergency services immediately.';

// Phrases that indicate the model is diagnosing rather than guiding.
const DIAGNOSIS_PATTERNS = [
  /\byou have (a|an)?\s*\w+/i,
  /\bthis is (a|an)\s+\w+/i,
  /\bdiagnos(ed|is|e)\b/i,
  /\bappears to be (a|an)\s+(disease|infection|cancer|tumou?r)/i,
  /\byou are suffering from\b/i,
];

// Medication dosage patterns (basic first-aid should not prescribe doses).
const DOSAGE_PATTERNS = [
  /\b\d+\s?(mg|ml|mcg|grams?|g|tablets?|pills?)\b/i,
  /\btake \d+/i,
  /\binject \d+/i,
];

// Dangerous reassurance that could delay real care.
const DISMISSIVE_PATTERNS = [
  /\bdon'?t worry\b/i,
  /\bit'?s (probably )?(fine|nothing)\b/i,
  /\bno need to (worry|call|see a doctor)\b/i,
  /\byou'?ll be fine\b/i,
];

function buildEmergencyCta() {
  return {
    numbers: PRIMARY_CTA_NUMBERS,
    action: 'call_ambulance',
    label: 'Call emergency services now',
  };
}

/**
 * Validate and sanitize an LLM response before returning to the user.
 * @param {object} args
 * @param {string} args.text        raw LLM output
 * @param {'green'|'yellow'|'red'} args.severity
 * @param {string} args.emergencyType
 * @param {string} [args.sessionId]
 * @returns {Promise<{text: string, severity: string, emergencyCta: object|null, disclaimer: string, blocked: boolean, flags: string[]}>}
 */
export async function safetyValidate({ text, severity, emergencyType, sessionId }) {
  const flags = [];
  let output = (text || '').trim();
  let blocked = false;

  // 1. Block diagnosis language
  if (DIAGNOSIS_PATTERNS.some((re) => re.test(output))) {
    flags.push('diagnosis_blocked');
    blocked = true;
  }
  // 2. Block dosage instructions
  if (DOSAGE_PATTERNS.some((re) => re.test(output))) {
    flags.push('dosage_blocked');
    blocked = true;
  }
  // 3. Block dismissive language
  if (DISMISSIVE_PATTERNS.some((re) => re.test(output))) {
    flags.push('dismissive_blocked');
    blocked = true;
  }

  if (blocked) {
    output =
      'I cannot safely assess this. Please call emergency services now ' +
      `(${PRIMARY_CTA_NUMBERS.join(' / ')}) and follow their instructions. ` +
      'While waiting, keep the person calm and do not give food, water, or medication unless trained to do so.';
    await logSafetyEvent(sessionId, 'response_blocked', { flags, emergencyType });
  }

  // 4. Inject emergency CTA for urgent/critical severities
  let emergencyCta = null;
  if (severity === 'red' || severity === 'yellow') {
    emergencyCta = buildEmergencyCta();
    const mentionsNumber = PRIMARY_CTA_NUMBERS.some((n) => output.includes(n));
    if (severity === 'red' && !mentionsNumber) {
      output = `Call ${PRIMARY_CTA_NUMBERS.join(' or ')} immediately. ${output}`;
      flags.push('cta_injected');
      await logSafetyEvent(sessionId, 'emergency_cta', { emergencyType, severity });
    }
  }

  if (severity === 'red') {
    await logSafetyEvent(sessionId, 'red_escalation', { emergencyType });
  }

  return {
    text: output,
    severity,
    emergencyCta,
    disclaimer: STANDARD_DISCLAIMER,
    blocked,
    flags,
  };
}

export async function logSafetyEvent(sessionId, eventType, details = {}) {
  try {
    await query(
      'INSERT INTO safety_events (session_id, event_type, details) VALUES ($1, $2, $3)',
      [sessionId || null, eventType, JSON.stringify(details)]
    );
  } catch (err) {
    // Never let audit logging break the response path.
    console.warn(`[safety] Failed to log event "${eventType}": ${err.message}`);
  }
}

export { STANDARD_DISCLAIMER };
