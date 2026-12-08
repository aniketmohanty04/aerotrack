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

const createCustomMarker = (color: string = '#2dd4bf', isLoading: boolean = false) => {
  return L.divIcon({
    className: 'custom-pin-marker',
    html: `
      <div style="position: relative; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">
        <div style="position: relative; width: 16px; height: 16px; border-radius: 50%; background-color: ${color}; opacity: ${isLoading ? '0.65' : '1'}; border: 2.5px solid #0e0f11; box-shadow: 0 0 0 1.5px rgba(244,244,245,0.85), 0 4px 12px rgba(0,0,0,0.7); transition: opacity 200ms ease;"></div>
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
  const markerColor = isLoading ? '#8e8e98' : (aqiInfo?.color || '#2dd4bf');
  const customIcon = createCustomMarker(markerColor, isLoading);
  const markerRef = useRef<L.Marker>(null);

  return (
    <div className="relative w-full h-[380px] lg:h-full min-h-[380px] rounded-xl overflow-hidden border border-white/[0.08] bg-[#0f0f10] isolate z-10">
      {/* Top-Right Coordinate Hint (keeps top-left zoom controls unobstructed) */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-2 bg-[#151619]/90 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/[0.08] text-xs text-[#b4b4bc] pointer-events-none">
        <Crosshair className="w-3.5 h-3.5 text-[#8e8e98]" strokeWidth={1.5} />
        <span>Click map to sample</span>
      </div>

      {/* Bottom-Left Station Pill */}
      <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 bg-[#151619]/92 backdrop-blur-md px-3 py-2 rounded-lg border border-white/[0.08] text-xs pointer-events-none shadow-lg">
        <span
          className="w-2 h-2 rounded-full flex-shrink-0"
          style={{ backgroundColor: markerColor }}
        />
        <span className="text-[#f4f4f5] font-medium truncate max-w-[155px]">
          {locationName || `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`}
        </span>
        {!isLoading && aqiValue != null && (
          <span className="text-[#b4b4bc] font-mono tabular-nums border-l border-white/[0.1] pl-2">
            AQI {aqiValue}
          </span>
        )}
      </div>

      {/* Bottom-Right Integrated Spatial AQI Color Key (above attribution) */}
      <div className="hidden sm:flex absolute bottom-7 right-3 z-20 items-center gap-2 bg-[#151619]/90 backdrop-blur-md px-2.5 py-1.5 rounded-lg border border-white/[0.08] text-xs pointer-events-none">
        <span className="text-[#8e8e98]">0</span>
        <div className="flex h-1.5 w-20 rounded-full overflow-hidden">
          <span className="flex-1 bg-[#4cc38a]" />
          <span className="flex-1 bg-[#f59e0b]" />
          <span className="flex-1 bg-[#f97316]" />
          <span className="flex-1 bg-[#ef4444]" />
          <span className="flex-1 bg-[#e11d48]" />
          <span className="flex-1 bg-[#991b1b]" />
        </div>
        <span className="text-[#8e8e98]">300+</span>
      </div>

      <MapContainer
        center={[lat, lon]}
        zoom={6}
        scrollWheelZoom={true}
        worldCopyJump={true}
        className="w-full h-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapClickHandler onSelect={onSelect} onLocationNameResolved={onLocationNameResolved} />
        <MapViewController lat={lat} lon={lon} />
        <Marker ref={markerRef} position={[lat, lon]} icon={customIcon}>
          <Popup>
            <div className="p-0.5 space-y-2 text-[#f4f4f5] min-w-[180px]">
              <div className="flex items-center gap-2 text-xs font-medium text-[#f4f4f5]">
                <MapPin className="w-4 h-4 text-[#8e8e98] flex-shrink-0" strokeWidth={1.5} />
                <span className="truncate max-w-[190px]">
                  {locationName || `${lat.toFixed(4)}, ${lon.toFixed(4)}`}
                </span>
              </div>
              <div className="text-xs text-[#8e8e98] font-mono tabular-nums">
                {lat.toFixed(4)}°, {lon.toFixed(4)}°
              </div>

              {isLoading ? (
                <div className="text-xs text-[#b4b4bc] pt-1 border-t border-white/[0.08]">
                  Sampling atmospheric station...
                </div>
              ) : aqiValue != null ? (
                <div className="space-y-1.5 pt-1.5 border-t border-white/[0.08]">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#8e8e98]">US AQI</span>
                    <span
                      className="px-2 py-0.5 rounded-md text-xs font-medium text-white font-mono tabular-nums"
                      style={{ backgroundColor: aqiInfo?.color || '#2dd4bf' }}
                    >
                      {aqiValue} · {aqiInfo?.category || 'Moderate'}
                    </span>
                  </div>
                  {aqiInfo?.description && (
                    <p className="text-xs text-[#b4b4bc] max-w-[210px] leading-snug">
                      {aqiInfo.description}
                    </p>
                  )}
                </div>
              ) : (
                <div className="text-xs text-[#8e8e98] pt-1 border-t border-white/[0.08]">
                  Sensor readings unavailable
                </div>
              )}
            </div>
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  );
};
