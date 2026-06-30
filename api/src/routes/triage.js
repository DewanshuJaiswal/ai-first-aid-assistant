// Interactive triage wizard routes. Questions come from hardcoded JSON
// decision trees (Layer 2) - never LLM-generated - for deterministic safety.

import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { loadTriageTree, resolveNextNode } from '../services/triageEngine.js';
import { recordTriageStep, updateSessionState } from '../services/sessionManager.js';
import { logSafetyEvent } from '../services/safetyGuard.js';
import { PRIMARY_CTA_NUMBERS } from '../data/emergencyNumbers.js';

export const triageRouter = Router();

function formatNode(nodeId, node) {
  if (!node) return null;
  return {
    node_id: nodeId,
    type: node.options || node.yes || node.no ? 'question' : 'step',
    question: node.question || null,
    instruction: node.instruction || null,
    severity: node.severity || null,
    options:
      node.options ||
      (node.yes || node.no
        ? [
            { value: 'yes', label: node.yes?.label || 'Yes' },
            { value: 'no', label: node.no?.label || 'No' },
          ]
        : null),
    is_terminal: !(node.options || node.yes || node.no),
    emergency_cta:
      node.severity === 'red'
        ? { numbers: PRIMARY_CTA_NUMBERS, action: 'call_ambulance' }
        : null,
  };
}

// GET /api/v1/triage/tree/:type - full decision tree (for inspection/UI)
triageRouter.get(
  '/tree/:type',
  asyncHandler(async (req, res) => {
    const tree = await loadTriageTree(req.params.type);
    if (!tree) return res.status(404).json({ error: 'No triage tree for this emergency type' });
    res.json(tree);
  })
);

// POST /api/v1/triage/start - begin a triage flow for an emergency type
triageRouter.post(
  '/start',
  asyncHandler(async (req, res) => {
    const { session_id: sessionId, emergency_type: emergencyType } = req.body || {};
    if (!emergencyType) return res.status(400).json({ error: 'emergency_type is required' });

    const tree = await loadTriageTree(emergencyType);
    if (!tree) return res.status(404).json({ error: 'No triage tree for this emergency type' });

    const startId = tree.start;
    const node = tree.nodes[startId];

    if (sessionId) {
      await updateSessionState(sessionId, {
        emergencyType,
        severity: node.severity || 'yellow',
        triageState: { current_node: startId, answers: [] },
      });
      await logSafetyEvent(sessionId, 'triage_started', { emergencyType });
    }

    res.json({
      emergency_type: emergencyType,
      title: tree.title,
      ...formatNode(startId, node),
    });
  })
);

// POST /api/v1/triage/answer - submit an answer, get the next node
triageRouter.post(
  '/answer',
  asyncHandler(async (req, res) => {
    const {
      session_id: sessionId,
      emergency_type: emergencyType,
      current_node: currentNode,
      answer,
    } = req.body || {};

    if (!emergencyType || !currentNode) {
      return res.status(400).json({ error: 'emergency_type and current_node are required' });
    }

    const tree = await loadTriageTree(emergencyType);
    if (!tree) return res.status(404).json({ error: 'No triage tree for this emergency type' });

    const resolved = resolveNextNode(tree, currentNode, answer);
    if (!resolved) return res.status(400).json({ error: 'Could not resolve next step' });

    const { nodeId, node } = resolved;

    if (sessionId) {
      await recordTriageStep(sessionId, {
        stepNumber: 0,
        question: tree.nodes[currentNode]?.question || '',
        userAnswer: answer,
        branch: nodeId,
        severity: node?.severity || null,
      });
      await updateSessionState(sessionId, {
        emergencyType,
        severity: node?.severity || null,
        triageState: { current_node: nodeId },
      });
      if (node?.severity === 'red') {
        await logSafetyEvent(sessionId, 'red_escalation', { emergencyType, nodeId });
      }
    }

    res.json({ emergency_type: emergencyType, ...formatNode(nodeId, node) });
  })
);
