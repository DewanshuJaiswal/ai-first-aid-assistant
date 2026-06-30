import { useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle } from 'react-leaflet';
import L from 'leaflet';
import type { Hospital } from '../types';
import { findHospitals } from '../services/api';

// Fix default marker icons (Leaflet + bundlers issue).
const icon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

export function HospitalMap({ t }: { t: (k: string) => string }) {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function locate() {
    setError(null);
    setBusy(true);
    if (!navigator.geolocation) {
      setError('Geolocation not supported by this browser.');
      setBusy(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(c);
        try {
          const res = await findHospitals(c.lat, c.lng, 7000);
          setHospitals(res.hospitals);
          if (res.hospitals.length === 0) setError('No facilities found nearby. Try widening the search.');
        } catch (e: any) {
          setError(e.message || 'Failed to load hospitals');
        } finally {
          setBusy(false);
        }
      },
      (err) => {
        setError(`Location error: ${err.message}`);
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div>
      <button className="primary-btn" onClick={locate} disabled={busy} style={{ width: '100%' }}>
        {busy ? <span className="spinner" /> : `📍 ${t('find_hospitals')}`}
      </button>
      {error && <div className="error-text">{error}</div>}

      {coords && (
        <div className="map-container">
          <MapContainer center={[coords.lat, coords.lng]} zoom={13} style={{ height: '100%', width: '100%' }}>
            <TileLayer
              attribution='&copy; OpenStreetMap contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <Circle center={[coords.lat, coords.lng]} radius={150} pathOptions={{ color: '#3b82f6' }} />
            {hospitals.map((h) => (
              <Marker key={h.id} position={[h.lat, h.lng]} icon={icon}>
                <Popup>
                  <strong>{h.name}</strong>
                  <br />
                  {h.distance_km} km away
                  {h.phone && (
                    <>
                      <br />
                      <a href={`tel:${h.phone}`}>{h.phone}</a>
                    </>
                  )}
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      )}

      <div className="hospital-list">
        {hospitals.map((h) => (
          <div key={h.id} className="hospital-item">
            <div>
              <div className="name">{h.name}</div>
              <div className="meta">
                {h.type} · {h.distance_km} km {h.address ? `· ${h.address}` : ''}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, textAlign: 'right' }}>
              {h.phone && <a href={`tel:${h.phone}`}>Call</a>}
              <a
                href={`https://www.openstreetmap.org/directions?to=${h.lat}%2C${h.lng}`}
                target="_blank"
                rel="noreferrer"
              >
                Directions
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
