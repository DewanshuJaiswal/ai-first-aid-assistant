export type Severity = 'green' | 'yellow' | 'red';

export type Language = 'en' | 'hi';

export interface EmergencyCta {
  numbers: string[];
  action: string;
  label?: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  severity?: Severity;
  emergencyType?: string;
  emergencyCta?: EmergencyCta | null;
  sources?: string[];
  disclaimer?: string;
  streaming?: boolean;
}

export interface TriageNode {
  emergency_type: string;
  title?: string;
  node_id: string;
  type: 'question' | 'step';
  question: string | null;
  instruction: string | null;
  severity: Severity | null;
  options: { value: string; label: string }[] | null;
  is_terminal: boolean;
  emergency_cta: EmergencyCta | null;
}

export interface Hospital {
  id: number;
  name: string;
  type: string;
  lat: number;
  lng: number;
  phone: string | null;
  address: string | null;
  emergency: boolean;
  distance_km: number;
}

export interface ImageAnalysis {
  analysis: string;
  severity: Severity;
  observations: string[];
  first_aid_steps: string[];
  disclaimer: string;
  mode: string;
}

export const EMERGENCY_TYPES = [
  { id: 'choking', label: 'Choking', icon: '😮‍💨' },
  { id: 'cpr', label: 'CPR / Unconscious', icon: '🫀' },
  { id: 'bleeding', label: 'Severe Bleeding', icon: '🩸' },
  { id: 'burns', label: 'Burns', icon: '🔥' },
  { id: 'fracture', label: 'Fracture', icon: '🦴' },
  { id: 'stroke', label: 'Stroke', icon: '🧠' },
  { id: 'heart_attack', label: 'Heart Attack', icon: '💔' },
  { id: 'seizure', label: 'Seizure', icon: '⚡' },
  { id: 'allergic_reaction', label: 'Allergic Reaction', icon: '🐝' },
  { id: 'poisoning', label: 'Poisoning', icon: '☠️' },
  { id: 'drowning', label: 'Drowning', icon: '🌊' },
  { id: 'snake_bite', label: 'Snake Bite', icon: '🐍' },
  { id: 'heat_stroke', label: 'Heat Stroke', icon: '🌡️' },
] as const;
