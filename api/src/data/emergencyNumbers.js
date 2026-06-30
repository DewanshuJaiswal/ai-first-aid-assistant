// India emergency contact numbers. 112 is the unified national emergency
// number; 102 (ambulance) and 108 (emergency medical services) are widely used.

export const NATIONAL_EMERGENCY_NUMBERS = {
  unified: '112',
  ambulance: '102',
  emergency_medical: '108',
  police: '100',
  fire: '101',
  women_helpline: '1091',
  disaster_management: '108',
  poison_control: '1800-116-117',
};

// A few state-specific ambulance variations can be added here over time.
// Defaults fall back to the national numbers.
export const STATE_EMERGENCY_NUMBERS = {
  default: NATIONAL_EMERGENCY_NUMBERS,
  // Example overrides (extend as needed):
  // 'maharashtra': { ...NATIONAL_EMERGENCY_NUMBERS, ambulance: '108' },
};

export function getEmergencyNumbers(state) {
  if (state && STATE_EMERGENCY_NUMBERS[state.toLowerCase()]) {
    return STATE_EMERGENCY_NUMBERS[state.toLowerCase()];
  }
  return NATIONAL_EMERGENCY_NUMBERS;
}

// Primary numbers shown in RED emergency call-to-action banners.
export const PRIMARY_CTA_NUMBERS = ['102', '108', '112'];
