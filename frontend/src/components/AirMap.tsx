import React, { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import axios from 'axios';
import { Crosshair, MapPin } from 'lucide-react';
import { AQIInfo } from '../types';

interface AirMapProps {
  lat: number;
  lon: number;
  locationName?: string;
  onSelect: (lat: number, lon: number, displayName?: string) => void;
  onLocationNameResolved?: (name: string) => void;
  aqiInfo?: AQIInfo;
  aqiValue?: number | null;
  isLoading?: boolean;
}

const createCustomMarker = (color: string = '#14b8a6', isLoading: boolean = false) => {
  return L.divIcon({
    className: 'custom-pin-marker',
    html: `
      <div style="position: relative; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">
        ${isLoading ? `<div style="position: absolute; width: 28px; height: 28px; border-radius: 50%; background-color: ${color}; opacity: 0.35; animation: ping 1.2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>` : ''}
        <div style="position: relative; width: 16px; height: 16px; border-radius: 50%; background-color: ${color}; border: 2.5px solid #09090b; box-shadow: 0 0 0 1.5px rgba(255,255,255,0.85), 0 4px 10px rgba(0,0,0,0.65);"></div>
      </div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
};

const API_BASE = import.meta.env.VITE_API_URL || '';

const MapClickHandler: React.FC<{
  onSelect: (lat: number, lon: number, displayName?: string) => void;
  onLocationNameResolved?: (name: string) => void;
}> = ({ onSelect, onLocationNameResolved }) => {
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onNameRef = useRef(onLocationNameResolved);
  onNameRef.current = onLocationNameResolved;
  const clickCounterRef = useRef<number>(0);

  useMapEvents({
    async click(e) {
      const wrapped = e.latlng.wrap();
      const lat = Math.max(-89.9, Math.min(89.9, wrapped.lat));
      const lon = ((wrapped.lng + 180) % 360 + 360) % 360 - 180;
      const currentClickId = ++clickCounterRef.current;

      const fallbackName = `${lat.toFixed(3)}°, ${lon.toFixed(3)}°`;
      onSelectRef.current(lat, lon, fallbackName);

      try {
        const res = await axios.get(`${API_BASE}/api/reverse-geocode/${lat}/${lon}`, {
          timeout: 4000,
        });
        if (clickCounterRef.current !== currentClickId) return;
        const { city, region, country } = res.data || {};
        const parts = [city, region, country].filter(Boolean);
        if (parts.length > 0 && onNameRef.current) {
          onNameRef.current(parts.join(', '));
          return;
        }
      } catch {
        /* fallback to BigDataCloud direct in browser */
      }

      try {
        const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`;
        const bdcRes = await axios.get(bdcUrl, { timeout: 4000 });
        if (clickCounterRef.current !== currentClickId) return;
        const bdcData = bdcRes.data || {};
        const parts = [bdcData.city || bdcData.locality, bdcData.principalSubdivision, bdcData.countryName].filter(Boolean);
        if (parts.length > 0 && onNameRef.current) {
          onNameRef.current(parts.join(', '));
        }
      } catch {
        /* keep existing coordinate fallback */
      }
    },
  });
  return null;
};

const MapViewController: React.FC<{ lat: number; lon: number }> = ({ lat, lon }) => {
  const map = useMap();
  useEffect(() => {
    map.flyTo([lat, lon], map.getZoom(), { duration: 1.0 });
  }, [lat, lon, map]);
  return null;
};

export const AirMap: React.FC<AirMapProps> = ({
  lat,
  lon,
  locationName,
  onSelect,
  onLocationNameResolved,
  aqiInfo,
  aqiValue,
  isLoading = false,
}) => {
  const markerColor = isLoading ? '#a1a1aa' : (aqiInfo?.color || '#14b8a6');
  const customIcon = createCustomMarker(markerColor, isLoading);
  const markerRef = useRef<L.Marker>(null);

  return (
    <div className="relative w-full h-[360px] lg:h-full min-h-[360px] rounded-xl overflow-hidden border border-zinc-800/90 bg-[#09090b]">
      {/* Subtle Top-Left Map Hint */}
      <div className="absolute top-3 left-3 z-[400] flex items-center gap-1.5 bg-[#09090b]/85 backdrop-blur-md px-2.5 py-1.5 rounded-md border border-zinc-800 text-[11px] text-zinc-400 pointer-events-none">
        <Crosshair className="w-3.5 h-3.5 text-zinc-400" />
        <span>Click map to sample any coordinates</span>
      </div>

      {/* Subtle Bottom-Left Station Pill */}
      <div className="absolute bottom-3 left-3 z-[400] flex items-center gap-2 bg-[#09090b]/90 backdrop-blur-md px-3 py-1.5 rounded-md border border-zinc-800 text-[11px] pointer-events-none">
        <span
          className="w-2 h-2 rounded-full flex-shrink-0"
          style={{ backgroundColor: markerColor }}
        />
        <span className="text-zinc-200 font-medium truncate max-w-[160px]">
          {locationName || `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`}
        </span>
        {!isLoading && aqiValue != null && (
          <span className="text-zinc-400 font-mono tabular-nums border-l border-zinc-800 pl-2">
            AQI {aqiValue}
          </span>
        )}
      </div>

      <MapContainer
        center={[lat, lon]}
        zoom={6}
        scrollWheelZoom={true}
        worldCopyJump={true}
        className="w-full h-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />
        <MapClickHandler onSelect={onSelect} onLocationNameResolved={onLocationNameResolved} />
        <MapViewController lat={lat} lon={lon} />
        <Marker ref={markerRef} position={[lat, lon]} icon={customIcon}>
          <Popup>
            <div className="p-0.5 space-y-1.5 text-zinc-200 min-w-[170px]">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
                <MapPin className="w-3.5 h-3.5 text-zinc-400 flex-shrink-0" />
                <span className="truncate max-w-[190px]">
                  {locationName || `${lat.toFixed(4)}, ${lon.toFixed(4)}`}
                </span>
              </div>
              <div className="text-[10px] text-zinc-500 font-mono tabular-nums">
                {lat.toFixed(4)}°, {lon.toFixed(4)}°
              </div>

              {isLoading ? (
                <div className="text-xs text-zinc-400 pt-1">Sampling atmospheric station...</div>
              ) : aqiValue != null ? (
                <div className="space-y-1 pt-0.5 border-t border-zinc-800/80">
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-xs text-zinc-400">US AQI</span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[11px] font-semibold text-white font-mono tabular-nums"
                      style={{ backgroundColor: aqiInfo?.color || '#14b8a6' }}
                    >
                      {aqiValue} · {aqiInfo?.category || 'Moderate'}
                    </span>
                  </div>
                  {aqiInfo?.description && (
                    <p className="text-[11px] text-zinc-400 max-w-[200px] leading-snug">
                      {aqiInfo.description}
                    </p>
                  )}
                </div>
              ) : (
                <div className="text-xs text-zinc-500 pt-1">Sensor readings unavailable.</div>
              )}
            </div>
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  );
};
