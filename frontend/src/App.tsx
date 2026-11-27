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
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col font-sans">
      {/* Top Command Bar */}
      <header className="sticky top-0 z-50 bg-[#09090b]/90 backdrop-blur-md border-b border-zinc-800/80">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-teal-400">
              <Wind className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-sm sm:text-base font-semibold tracking-tight text-zinc-50">
                AeroTrack
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400 border-l border-zinc-800 pl-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                Live
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-1 justify-end">
            <SearchBar onSelect={handleSelect} biasLat={lat} biasLon={lon} />
            {lastUpdated && (
              <span className="hidden lg:inline-block text-[11px] text-zinc-500 font-mono tabular-nums whitespace-nowrap pl-1">
                {lastUpdated}
              </span>
            )}
            <button
              onClick={() => fetchAllData(lat, lon)}
              disabled={isAnyLoading}
              className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800/80 text-zinc-400 hover:text-zinc-100 transition-colors disabled:opacity-50 flex-shrink-0"
              title="Refresh Telemetry"
              aria-label="Refresh Telemetry"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAnyLoading ? 'animate-spin text-teal-400' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Location Context & Quick Station Switcher */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-50">
              {locationName}
            </h1>
            <span className="text-xs text-zinc-500 font-mono tabular-nums">
              {formatCoords(lat, lon)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {PRESET_LOCATIONS.map((preset) => {
              const isActive = Math.abs(lat - preset.lat) < 0.05 && Math.abs(lon - preset.lon) < 0.05;
              return (
                <button
                  key={preset.name}
                  onClick={() => handleSelectLocation(preset.lat, preset.lon, `${preset.name}, ${preset.country}`)}
                  className={`px-3 py-1 rounded-md text-xs whitespace-nowrap transition-colors border ${
                    isActive
                      ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-medium'
                      : 'bg-zinc-900/70 text-zinc-400 border-zinc-800/90 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </section>

        {/* Dismissible Alert Banner */}
        {error && (
          <div className="bg-rose-950/30 border border-rose-500/30 text-rose-200 px-4 py-2.5 rounded-lg flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
              <span>{error}</span>
            </div>
            <button
              onClick={() => setError(null)}
              className="text-rose-300 hover:text-white text-base leading-none px-1.5 py-0.5 rounded transition-colors focus:outline-none"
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

        {/* Analytical Time-Series & ML Forecast Row */}
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <div className="min-w-0">
            {isTrendsLoading && !trends ? (
              <div className="h-[440px] rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5 flex flex-col justify-between animate-pulse">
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
              <div className="h-[440px] rounded-xl border border-zinc-800/90 bg-zinc-900/40 flex flex-col items-center justify-center p-6 text-center space-y-2.5">
                <TrendingUp className="w-8 h-8 text-zinc-600" />
                <h3 className="text-sm font-medium text-zinc-300">7-Day Trend History Unavailable</h3>
                <p className="text-xs text-zinc-500 max-w-sm">
                  Historical air quality observations could not be loaded for these coordinates.
                </p>
              </div>
            )}
          </div>

          <div className="min-w-0">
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
      <footer className="border-t border-zinc-800/80 bg-[#09090b] py-5 mt-8">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
          <span className="font-medium text-zinc-400">AeroTrack</span>
          <span>Open-Meteo Atmospheric Observation Network · XGBoost Conformal Forecasting</span>
        </div>
      </footer>
    </div>
  );
};

export default App;
