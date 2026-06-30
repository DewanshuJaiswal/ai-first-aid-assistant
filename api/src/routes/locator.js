import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { findHospitals } from '../services/locator.js';
import { getEmergencyNumbers, NATIONAL_EMERGENCY_NUMBERS } from '../data/emergencyNumbers.js';

export const locatorRouter = Router();

// GET /api/v1/locator/hospitals?lat=&lng=&radius=
locatorRouter.get(
  '/hospitals',
  asyncHandler(async (req, res) => {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const radius = Math.min(parseInt(req.query.radius || '5000', 10), 25000);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return res.status(400).json({ error: 'lat and lng query params are required' });
    }
    const result = await findHospitals({ lat, lng, radius });
    res.json(result);
  })
);

// GET /api/v1/locator/emergency-numbers?state=
locatorRouter.get('/emergency-numbers', (req, res) => {
  const state = req.query.state;
  res.json({
    country: 'IN',
    state: state || null,
    numbers: getEmergencyNumbers(state),
    national: NATIONAL_EMERGENCY_NUMBERS,
  });
});
