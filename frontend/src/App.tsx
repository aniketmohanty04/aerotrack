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
  MapPin,
  Clock,
  Compass,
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
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Top Navbar */}
      <header className="sticky top-0 z-50 backdrop-blur-xl bg-slate-950/80 border-b border-slate-800">
        <div className="max-w-[1700px] w-full mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-cyan-400 shadow-sm">
              <Wind className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                  AeroTrack
                </h1>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-900 text-slate-300 border border-slate-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  Atmospheric Telemetry
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Open-Meteo Environmental Intelligence & XGBoost 24-Hour Forecasting
              </p>
            </div>
          </div>

          {/* Quick Refresh & Time */}
          <div className="flex items-center gap-3">
            {lastUpdated && (
              <span className="hidden md:flex items-center gap-1.5 text-xs text-slate-400">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                Updated at {lastUpdated}
              </span>
            )}
            <button
              onClick={() => fetchAllData(lat, lon)}
              disabled={isAnyLoading}
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition-all disabled:opacity-50"
              title="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${isAnyLoading ? 'animate-spin text-cyan-400' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1700px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Search & Location Bar */}
        <section className="bg-slate-900/70 border border-slate-800 backdrop-blur-md rounded-2xl p-4 shadow-xl space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Autocomplete Search Bar */}
            <SearchBar onSelect={handleSelect} />

            {/* Current Selected Location Indicator */}
            <div className="flex items-center gap-2 text-slate-300">
              <MapPin className="w-4 h-4 text-cyan-400 flex-shrink-0" />
              <span className="text-sm font-bold text-white">{locationName}</span>
              <span className="text-xs text-slate-400 font-mono">
                ({lat.toFixed(3)}°, {lon.toFixed(3)}°)
              </span>
            </div>
          </div>

          {/* Preset City Quick Buttons */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1">
            <span className="text-xs font-medium text-slate-400 flex items-center gap-1 flex-shrink-0">
              <Compass className="w-3.5 h-3.5 text-slate-500" /> Presets:
            </span>
            {PRESET_LOCATIONS.map((preset) => (
              <button
                key={preset.name}
                onClick={() => handleSelectLocation(preset.lat, preset.lon, `${preset.name}, ${preset.country}`)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border ${
                  Math.abs(lat - preset.lat) < 0.05 && Math.abs(lon - preset.lon) < 0.05
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 shadow-sm'
                    : 'bg-slate-950/80 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {preset.name}
              </button>
            ))}
          </div>
        </section>

        {/* Dismissible Alert Banner above the Map */}
        {error && (
          <div className="bg-rose-950/40 border border-rose-500/30 text-rose-200 px-4 py-3 rounded-xl mb-6 flex items-center justify-between shadow-sm">
            <span className="font-medium text-xs sm:text-sm">{error}</span>
            <button
              onClick={() => setError(null)}
              className="text-rose-300 hover:text-white text-lg font-semibold leading-none px-2 py-1 rounded transition-colors focus:outline-none"
              aria-label="Dismiss alert"
            >
              ×
            </button>
          </div>
        )}

        {/* Map and Main Live Cards Row */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Leaflet Map (Left Column) */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-sm font-bold text-slate-300 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-cyan-400" />
                Interactive Air Quality Map
              </h2>
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-3.5 py-2.5 shadow-sm">
                <div className="text-xs text-slate-400 font-medium">
                  Selected: <span className="text-sm font-bold text-white">{locationName}</span>
                </div>
                <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                  {formatCoords(lat, lon)}
                </div>
              </div>
            </div>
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

          {/* Pollutant Cards & Highlights (Right Column) */}
          <div className="lg:col-span-7 min-w-0 w-full">
            <div className="mb-2 text-xs font-semibold text-slate-300">
              Showing data for: <span className="text-white font-bold">{locationName}</span>
            </div>
            <PollutantCards
              data={airQuality}
              trends={trends}
              isLoading={isAirQualityLoading}
              onRetry={() => fetchAllData(lat, lon)}
            />
          </div>
        </section>

        {/* Health Advisory & Protective Measures */}
        {airQuality && !isAirQualityLoading && (
          <Recommendations
            aqiValue={airQuality.us_aqi}
            aqiInfo={airQuality.aqi_info}
          />
        )}

        {/* Charts Grid: 7-Day Trends and 24-Hour ML Forecast */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 7-Day Historical Trend Chart */}
          <div>
            {isTrendsLoading && !trends ? (
              <div className="h-[470px] rounded-2xl border border-slate-800 bg-slate-900/40 animate-pulse flex items-center justify-center">
                <p className="text-sm text-slate-400">Loading 7-day trend history...</p>
              </div>
            ) : trends ? (
              <TrendChart data={trends} />
            ) : (
              <div className="h-[470px] rounded-2xl border border-slate-800 bg-slate-900/40 flex flex-col items-center justify-center p-6 text-center space-y-3">
                <TrendingUp className="w-10 h-10 text-slate-600" />
                <h3 className="text-sm font-semibold text-slate-300">7-Day Trend History Unavailable</h3>
                <p className="text-xs text-slate-500 max-w-sm">Historical air quality observations could not be loaded for these coordinates.</p>
              </div>
            )}
          </div>

          {/* 24-Hour XGBoost Forecast Chart */}
          <div>
            <ForecastChart
              data={forecast}
              isLoading={isForecastLoading}
              error={forecastError}
            />
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950/90 py-6 mt-12 text-center text-xs text-slate-400 space-y-1">
        <p className="font-medium text-slate-300">
          AeroTrack • Environmental Intelligence & Atmospheric Forecasting Platform
        </p>
        <p className="text-slate-500">
          Open-Meteo Atmospheric Observation Network • XGBoost Conformal Inference Engine
        </p>
      </footer>
    </div>
  );
};

export default App;
