// Hospital / ambulance locator using OpenStreetMap Overpass API (free, no key).
// Results are cached in-memory briefly to respect fair-use limits.

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.openstreetmap.ru/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cache = new Map(); // key -> { ts, data }
const CACHE_TTL_MS = 5 * 60 * 1000;

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function buildQuery(lat, lng, radius) {
  // Hospitals, clinics, and ambulance stations near the point.
  return `[out:json][timeout:25];
(
  node["amenity"="hospital"](around:${radius},${lat},${lng});
  way["amenity"="hospital"](around:${radius},${lat},${lng});
  node["amenity"="clinic"](around:${radius},${lat},${lng});
  node["emergency"="ambulance_station"](around:${radius},${lat},${lng});
);
out center tags;`;
}

export async function findHospitals({ lat, lng, radius = 5000 }) {
  const key = `${lat.toFixed(3)},${lng.toFixed(3)},${radius}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  const body = `data=${encodeURIComponent(buildQuery(lat, lng, radius))}`;
  let lastErr;
  // Try each endpoint; on 429/503 (rate limit / busy), back off and retry once.
  for (const endpoint of OVERPASS_ENDPOINTS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'EmergencyFirstAidAssistant/1.0 (portfolio project)',
          },
          body,
          signal: AbortSignal.timeout(30000),
        });
        if (res.status === 429 || res.status === 503) {
          lastErr = new Error(`Overpass ${res.status}`);
          await sleep(1500 * (attempt + 1));
          continue; // retry same endpoint, then move on
        }
        if (!res.ok) throw new Error(`Overpass ${res.status}`);
        const json = await res.json();
        const results = (json.elements || [])
          .map((el) => {
            const elLat = el.lat ?? el.center?.lat;
            const elLng = el.lon ?? el.center?.lon;
            if (elLat == null || elLng == null) return null;
            const tags = el.tags || {};
            return {
              id: el.id,
              name: tags.name || tags['name:en'] || 'Unnamed facility',
              type: tags.amenity || tags.emergency || 'hospital',
              lat: elLat,
              lng: elLng,
              phone: tags.phone || tags['contact:phone'] || null,
              address: [tags['addr:street'], tags['addr:city']].filter(Boolean).join(', ') || null,
              emergency: tags.emergency === 'yes',
              distance_km: Number(haversineKm(lat, lng, elLat, elLng).toFixed(2)),
            };
          })
          .filter(Boolean)
          .sort((a, b) => a.distance_km - b.distance_km)
          .slice(0, 20);

        const data = { count: results.length, hospitals: results };
        cache.set(key, { ts: Date.now(), data });
        return data;
      } catch (err) {
        lastErr = err;
        break; // non-rate-limit error: move on to the next endpoint
      }
    }
  }
  throw new Error(`All Overpass endpoints failed: ${lastErr?.message}`);
}
