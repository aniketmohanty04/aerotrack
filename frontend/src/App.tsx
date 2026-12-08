import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  AirQualityData,
  TrendData,
  ForecastData,
  LocationPreset,
} from './types';
import {
  fetchDirectAirQuality,
  fetchDirectTrends,
  fetchDirectForecast,
} from './services/openMeteoService';
import { AirMap } from './components/AirMap';
import { PollutantCards } from './components/PollutantCards';
import { TrendChart } from './components/TrendChart';
import { ForecastChart } from './components/ForecastChart';
import { Recommendations } from './components/Recommendations';
import { SearchBar } from './components/SearchBar';
import {
  RefreshCw,
  Wind,
  AlertCircle,
  TrendingUp,
} from 'lucide-react';

// Preset locations for quick navigation
const PRESET_LOCATIONS: LocationPreset[] = [
  { name: 'New Delhi', lat: 28.6139, lon: 77.2090, country: 'India' },
  { name: 'London', lat: 51.5074, lon: -0.1278, country: 'United Kingdom' },
  { name: 'New York', lat: 40.7128, lon: -74.0060, country: 'United States' },
  { name: 'Tokyo', lat: 35.6762, lon: 139.6503, country: 'Japan' },
  { name: 'Beijing', lat: 39.9042, lon: 116.4074, country: 'China' },
  { name: 'Paris', lat: 48.8566, lon: 2.3522, country: 'France' },
];

const API_BASE = import.meta.env.VITE_API_URL || '';

const formatCoords = (latitude: number, longitude: number): string => {
  const latDir = latitude >= 0 ? 'N' : 'S';
  const lonDir = longitude >= 0 ? 'E' : 'W';
  return `${Math.abs(latitude).toFixed(4)}° ${latDir}, ${Math.abs(longitude).toFixed(4)}° ${lonDir}`;
};

export const App: React.FC = () => {
  // Location state
  const [lat, setLat] = useState<number>(28.6139);
  const [lon, setLon] = useState<number>(77.2090);
  const [locationName, setLocationName] = useState<string>('New Delhi, India');

  // Track active coordinates and in-flight request sequence to prevent race conditions
  const coordsRef = useRef({ lat: 28.6139, lon: 77.2090 });
  const reqIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Data states
  const [airQuality, setAirQuality] = useState<AirQualityData | null>(null);
  const [trends, setTrends] = useState<TrendData | null>(null);
  const [forecast, setForecast] = useState<ForecastData | null>(null);
  const [forecastError, setForecastError] = useState<string | null>(null);

  // Loading states
  const [isAirQualityLoading, setIsAirQualityLoading] = useState<boolean>(true);
  const [isTrendsLoading, setIsTrendsLoading] = useState<boolean>(true);
  const [isForecastLoading, setIsForecastLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  // Fetch all 3 endpoints concurrently with independent state updates for instant rendering
  const fetchAllData = useCallback(async (targetLat: number, targetLon: number) => {
    const currentReqId = ++reqIdRef.current;

    // Immediately abort any previous in-flight requests to instantly free browser sockets
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const signal = controller.signal;

    // Immediately clear previous location data so old AQI never hovers or flashes on the new location
    setAirQuality(null);
    setTrends(null);
    setForecast(null);
    setIsAirQualityLoading(true);
    setIsTrendsLoading(true);
    setIsForecastLoading(true);
    setError(null);
    setForecastError(null);

    // 1. Live Air Quality telemetry (Render backend with direct Open-Meteo fallback)
    const pAirQuality = axios
      .get<AirQualityData>(`${API_BASE}/api/air-quality/${targetLat}/${targetLon}`, {
        signal,
        timeout: 4000,
      })
      .then((res) => {
        if (reqIdRef.current !== currentReqId) return;
        setAirQuality(res.data);
        setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      })
      .catch(async (err) => {
        if (axios.isCancel(err) || reqIdRef.current !== currentReqId) return;
        try {
          const directData = await fetchDirectAirQuality(targetLat, targetLon);
          if (reqIdRef.current !== currentReqId) return;
          setAirQuality(directData);
          setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
          setError(null);
        } catch {
          if (reqIdRef.current !== currentReqId) return;
          setAirQuality(null);
          if (err.response?.status === 400) {
            setError("Invalid location. Please click somewhere within the valid map range.");
          } else {
            setError("Failed to fetch air quality data. Check your connection.");
          }
        }
      })
      .finally(() => {
        if (reqIdRef.current === currentReqId) {
          setIsAirQualityLoading(false);
        }
      });

    // 2. 7-Day Historical Trends (Render backend with direct Open-Meteo fallback)
    const pTrends = axios
      .get<TrendData>(`${API_BASE}/api/trends/${targetLat}/${targetLon}`, {
        signal,
        timeout: 4000,
      })
      .then((res) => {
        if (reqIdRef.current !== currentReqId) return;
        setTrends(res.data);
      })
      .catch(async (err) => {
        if (axios.isCancel(err) || reqIdRef.current !== currentReqId) return;
        try {
          const directTrends = await fetchDirectTrends(targetLat, targetLon);
          if (reqIdRef.current !== currentReqId) return;
          setTrends(directTrends);
        } catch {
          if (reqIdRef.current !== currentReqId) return;
          setTrends(null);
        }
      })
      .finally(() => {
        if (reqIdRef.current === currentReqId) {
          setIsTrendsLoading(false);
        }
      });

    // 3. 24-Hour ML PM2.5 Forecast (Render backend with direct real Open-Meteo fallback)
    const pForecast = axios
      .get<ForecastData>(`${API_BASE}/api/predict/${targetLat}/${targetLon}`, {
        signal,
        timeout: 6000,
      })
      .then((res) => {
        if (reqIdRef.current !== currentReqId) return;
        const fData = res.data;
        if (fData.status === 'error') {
          throw new Error((fData as any).message || 'Forecast unavailable.');
        } else {
          setForecast(fData);
          setForecastError(null);
        }
      })
      .catch(async (err) => {
        if (axios.isCancel(err) || reqIdRef.current !== currentReqId) return;
        try {
          const directForecast = await fetchDirectForecast(targetLat, targetLon);
          if (reqIdRef.current !== currentReqId) return;
          setForecast(directForecast);
          setForecastError(null);
        } catch {
          if (reqIdRef.current !== currentReqId) return;
          setForecast(null);
          setForecastError('Atmospheric forecast is currently unavailable for this location.');
        }
      })
      .finally(() => {
        if (reqIdRef.current === currentReqId) {
          setIsForecastLoading(false);
        }
      });

    await Promise.allSettled([pAirQuality, pTrends, pForecast]);
  }, []);

  // Handle location update with optional displayName
  const handleSelect = (newLat: number, newLon: number, displayName?: string) => {
    coordsRef.current = { lat: newLat, lon: newLon };
    setLat(newLat);
    setLon(newLon);
    if (displayName) {
      setLocationName(displayName);
    } else {
      setLocationName(`${newLat.toFixed(3)}°, ${newLon.toFixed(3)}°`);
    }
    // Always trigger fresh calculation for newly selected coordinates
    fetchAllData(newLat, newLon);
  };

  const handleUpdateLocationName = (name: string) => {
    setLocationName(name);
  };

  const handleSelectLocation = handleSelect;

  // Trigger initial fetch on component mount
  useEffect(() => {
    fetchAllData(28.6139, 77.2090);
  }, [fetchAllData]);

  const isAnyLoading = isAirQualityLoading || isTrendsLoading || isForecastLoading;

  return (
    <div className="min-h-screen bg-[#0e0f11] text-[#f4f4f5] flex flex-col font-sans">
      {/* Top Command Bar */}
      <header className="sticky top-0 z-50 bg-[#0e0f11]/95 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#151619] border border-white/[0.08] flex items-center justify-center text-[#2dd4bf] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
              <Wind className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="flex items-center gap-3">
              <span className="text-base font-medium tracking-tight text-[#f4f4f5]">
                AeroTrack
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#8e8e98] border-l border-white/[0.08] pl-3">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2dd4bf]" />
                Live
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-1 justify-end min-w-0">
            <SearchBar onSelect={handleSelect} biasLat={lat} biasLon={lon} />
            {lastUpdated && (
              <span className="hidden lg:inline-block text-xs text-[#8e8e98] font-mono tabular-nums whitespace-nowrap">
                {lastUpdated}
              </span>
            )}
            <button
              onClick={() => fetchAllData(lat, lon)}
              disabled={isAnyLoading}
              className="p-2 rounded-lg bg-[#151619] border border-white/[0.08] hover:border-white/[0.16] hover:bg-[#1d1f24] text-[#b4b4bc] hover:text-[#f4f4f5] transition-[colors,transform] duration-150 active:scale-[0.98] disabled:opacity-50 flex-shrink-0"
              title="Refresh telemetry"
              aria-label="Refresh telemetry"
            >
              <RefreshCw
                className={`w-4 h-4 ${isAnyLoading ? 'animate-spin text-[#2dd4bf]' : ''}`}
                strokeWidth={1.5}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Location Context & Quick Station Switcher */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-xl sm:text-2xl font-medium tracking-[-0.015em] text-[#f4f4f5]">
              {locationName}
            </h1>
            <span className="text-xs text-[#8e8e98] font-mono tabular-nums">
              {formatCoords(lat, lon)}
            </span>
          </div>

          {/* Preset Switcher with Subtle Fade Mask on Mobile Overflow */}
          <div className="relative min-w-0">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pr-6 lg:pr-0">
              {PRESET_LOCATIONS.map((preset) => {
                const isActive = Math.abs(lat - preset.lat) < 0.05 && Math.abs(lon - preset.lon) < 0.05;
                return (
                  <button
                    key={preset.name}
                    onClick={() => handleSelectLocation(preset.lat, preset.lon, `${preset.name}, ${preset.country}`)}
                    className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap transition-[colors,transform] duration-150 active:scale-[0.98] border ${
                      isActive
                        ? 'bg-[#ededed] text-[#0e0f11] border-[#ededed] font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]'
                        : 'bg-[#151619] text-[#b4b4bc] border-white/[0.08] hover:border-white/[0.16] hover:text-[#f4f4f5]'
                    }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>
            <div className="pointer-events-none absolute top-0 right-0 bottom-0 w-8 bg-gradient-to-l from-[#0e0f11] to-transparent lg:hidden" />
          </div>
        </section>

        {/* Dismissible Alert Banner */}
        {error && (
          <div className="bg-[#231517] border border-rose-500/30 text-rose-200 px-4 py-3 rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" strokeWidth={1.5} />
              <span>{error}</span>
            </div>
            <button
              onClick={() => setError(null)}
              className="text-rose-300 hover:text-white text-base leading-none px-2 py-1 rounded transition-colors focus:outline-none"
              aria-label="Dismiss alert"
            >
              ×
            </button>
          </div>
        )}

        {/* Primary Telemetry & Spatial Map Row */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 min-w-0 w-full">
            <PollutantCards
              data={airQuality}
              trends={trends}
              isLoading={isAirQualityLoading}
              onRetry={() => fetchAllData(lat, lon)}
            />
          </div>

          <div className="lg:col-span-5 min-w-0 w-full">
            <AirMap
              lat={lat}
              lon={lon}
              locationName={locationName}
              onSelect={handleSelectLocation}
              onLocationNameResolved={handleUpdateLocationName}
              aqiInfo={airQuality?.aqi_info}
              aqiValue={airQuality?.us_aqi}
              isLoading={isAirQualityLoading}
            />
          </div>
        </section>

        {/* Asymmetric Analytical Time-Series (7 cols) & Predictive Model (5 cols) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 min-w-0">
            {isTrendsLoading && !trends ? (
              <div className="h-[440px] rounded-xl border border-white/[0.08] bg-[#151619] p-5 flex flex-col justify-between animate-pulse">
                <div className="flex justify-between items-center">
                  <div className="space-y-2">
                    <div className="h-4 w-40 bg-zinc-800 rounded" />
                    <div className="h-3 w-56 bg-zinc-800/70 rounded" />
                  </div>
                  <div className="h-8 w-36 bg-zinc-800 rounded-lg" />
                </div>
                <div className="h-[260px] w-full bg-zinc-800/30 rounded-lg" />
                <div className="h-3 w-64 bg-zinc-800/50 rounded mx-auto" />
              </div>
            ) : trends ? (
              <TrendChart data={trends} />
            ) : (
              <div className="h-[440px] rounded-xl border border-white/[0.08] bg-[#151619] flex flex-col items-center justify-center p-6 text-center space-y-3">
                <TrendingUp className="w-6 h-6 text-[#8e8e98]" strokeWidth={1.5} />
                <h3 className="text-sm font-medium text-[#f4f4f5]">7-Day Trend History Unavailable</h3>
                <p className="text-xs text-[#8e8e98] max-w-sm">
                  Historical air quality observations could not be loaded for these coordinates
                </p>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 min-w-0">
            <ForecastChart
              data={forecast}
              isLoading={isForecastLoading}
              error={forecastError}
            />
          </div>
        </section>

        {/* Health & Exposure Guidance */}
        {airQuality && !isAirQualityLoading && (
          <Recommendations
            aqiValue={airQuality.us_aqi}
            aqiInfo={airQuality.aqi_info}
          />
        )}
      </main>

      {/* Minimalist Footer */}
      <footer className="border-t border-white/[0.08] bg-[#0e0f11] py-6 mt-8">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#8e8e98]">
          <span className="font-medium text-[#b4b4bc]">AeroTrack</span>
          <span>Open-Meteo Atmospheric Observation Network · XGBoost Conformal Forecasting</span>
        </div>
      </footer>
    </div>
  );
};

export default App;
