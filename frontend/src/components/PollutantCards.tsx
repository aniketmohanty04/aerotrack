import React from 'react';
import { AirQualityData, PollutantDetail, TrendData } from '../types';
import { Info, AlertCircle, RefreshCw } from 'lucide-react';
import { getHighestAqiOfDay, formatHourDisplay, getAqiCategory } from '../services/openMeteoService';

interface PollutantCardsProps {
  data?: AirQualityData | null;
  trends?: TrendData | null;
  isLoading?: boolean;
  onRetry?: () => void;
}

const getRatingStyle = (rating: PollutantDetail['rating']) => {
  switch (rating) {
    case 'good':
      return { text: 'Good', dot: '#10b981', textClass: 'text-emerald-400' };
    case 'moderate':
      return { text: 'Moderate', dot: '#f59e0b', textClass: 'text-amber-400' };
    case 'unhealthy_sensitive':
      return { text: 'USG', dot: '#f97316', textClass: 'text-orange-400' };
    case 'unhealthy':
      return { text: 'Unhealthy', dot: '#ef4444', textClass: 'text-red-400' };
    case 'very_unhealthy':
      return { text: 'Very Unhealthy', dot: '#e11d48', textClass: 'text-rose-400' };
    case 'hazardous':
      return { text: 'Hazardous', dot: '#be123c', textClass: 'text-rose-300' };
    default:
      return { text: 'Normal', dot: '#71717a', textClass: 'text-zinc-400' };
  }
};

// Reference upper scales for subtle visual progress micro-bar (WHO / US EPA upper thresholds)
const POLLUTANT_SCALES: Record<string, { ceiling: number; refLabel: string }> = {
  pm2_5: { ceiling: 150, refLabel: 'WHO 24h: 15' },
  pm10: { ceiling: 250, refLabel: 'WHO 24h: 45' },
  nitrogen_dioxide: { ceiling: 200, refLabel: 'WHO 24h: 25' },
  sulphur_dioxide: { ceiling: 150, refLabel: 'WHO 24h: 40' },
  ozone: { ceiling: 180, refLabel: 'WHO 8h: 100' },
  carbon_monoxide: { ceiling: 10000, refLabel: 'WHO 24h: 4k' },
};

const PollutantSkeleton: React.FC = () => {
  return (
    <div className="space-y-4 animate-pulse h-full flex flex-col">
      <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-3">
            <div className="h-3 w-28 bg-zinc-800 rounded" />
            <div className="flex items-baseline gap-3">
              <div className="h-12 w-20 bg-zinc-800 rounded-lg" />
              <div className="h-6 w-28 bg-zinc-800 rounded" />
            </div>
            <div className="h-3.5 w-64 bg-zinc-800/70 rounded" />
          </div>
          <div className="w-36 h-16 bg-zinc-800/50 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 flex-1">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4 flex flex-col justify-between space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-14 bg-zinc-800 rounded" />
              <div className="h-3 w-12 bg-zinc-800/80 rounded" />
            </div>
            <div className="h-7 w-16 bg-zinc-800 rounded" />
            <div className="h-1 w-full bg-zinc-800/60 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
};

export const PollutantCards: React.FC<PollutantCardsProps> = ({ data, trends, isLoading, onRetry }) => {
  const highestInfo = React.useMemo(() => {
    if (!data) return null;
    if (data.highest_aqi_today !== undefined && data.highest_aqi_today !== null) {
      const val = data.highest_aqi_today;
      const t = data.highest_aqi_time || data.time || '';
      return {
        highestAqi: val,
        timeStr: t,
        formattedTime: formatHourDisplay(t),
        aqiInfo: data.highest_aqi_info || getAqiCategory(val),
      };
    }
    return getHighestAqiOfDay(trends, data.us_aqi, data.time);
  }, [data, trends]);

  if (isLoading) {
    return <PollutantSkeleton />;
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-8 text-center space-y-3 h-full flex flex-col items-center justify-center">
        <div className="w-10 h-10 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-400">
          <AlertCircle className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-zinc-100">Air Quality Telemetry Unavailable</h3>
          <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
            Real-time sensor readings could not be retrieved from atmospheric monitoring stations for this location.
          </p>
        </div>
        {onRetry && (
          <button
            onClick={onRetry}
            className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-zinc-100 hover:bg-white text-zinc-950 transition-colors inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Telemetry
          </button>
        )}
      </div>
    );
  }

  const { us_aqi, aqi_info, pollutants } = data;

  const pollutantList: Array<{ key: string; item: PollutantDetail }> = [
    { key: 'pm2_5', item: pollutants.pm2_5 },
    { key: 'pm10', item: pollutants.pm10 },
    { key: 'nitrogen_dioxide', item: pollutants.nitrogen_dioxide },
    { key: 'sulphur_dioxide', item: pollutants.sulphur_dioxide },
    { key: 'ozone', item: pollutants.ozone },
    { key: 'carbon_monoxide', item: pollutants.carbon_monoxide },
  ];

  return (
    <div className="space-y-3.5 h-full flex flex-col justify-between">
      {/* Primary Station Readout Card */}
      <div className="relative overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-900/45 p-5">
        <div
          className="absolute top-0 left-0 bottom-0 w-1"
          style={{ backgroundColor: aqi_info.color }}
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pl-2">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                US EPA Air Quality Index
              </span>
              {(data.is_capped || data.us_aqi_capped) && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
                  Capped at 500
                </span>
              )}
            </div>

            <div className="flex items-center gap-3.5">
              <span className="text-4xl sm:text-5xl font-semibold tracking-tight text-zinc-50 font-mono tabular-nums">
                {us_aqi ?? 'N/A'}
              </span>
              <span
                className="text-xs font-semibold px-2.5 py-1 rounded-md border"
                style={{
                  backgroundColor: `${aqi_info.color}18`,
                  color: aqi_info.color,
                  borderColor: `${aqi_info.color}40`,
                }}
              >
                {aqi_info.category}
              </span>
            </div>

            <p className="text-xs text-zinc-400 max-w-lg leading-relaxed">
              {aqi_info.description}
            </p>
          </div>

          {/* Right Telemetry Side-Specs (No Duplicate Current AQI!) */}
          <div className="flex sm:flex-col justify-between sm:justify-center gap-3 border-t sm:border-t-0 sm:border-l border-zinc-800/80 pt-3.5 sm:pt-0 sm:pl-5 min-w-[165px]">
            <div>
              <span className="text-[11px] text-zinc-500 block">Peak Recorded Today</span>
              {highestInfo ? (
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span
                    className="text-xl font-semibold font-mono tabular-nums"
                    style={{ color: highestInfo.aqiInfo.color }}
                  >
                    {highestInfo.highestAqi}
                  </span>
                  <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                    {highestInfo.formattedTime ? `at ${highestInfo.formattedTime}` : highestInfo.aqiInfo.category}
                  </span>
                </div>
              ) : (
                <span className="text-lg font-mono text-zinc-500 mt-0.5 block">--</span>
              )}
            </div>

            {data.time && (
              <div className="sm:border-t sm:border-zinc-800/70 sm:pt-2.5">
                <span className="text-[11px] text-zinc-500 block">Station Timestamp</span>
                <span className="text-xs text-zinc-300 font-mono tabular-nums mt-0.5 block">
                  {new Date(data.time).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 6-Pollutant Telemetry Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 flex-1">
        {pollutantList.map(({ key, item }) => {
          const style = getRatingStyle(item.rating);
          const scale = POLLUTANT_SCALES[key] || { ceiling: 100, refLabel: '' };
          const numericVal = item.value ?? 0;
          const pct = item.value !== null ? Math.min(100, Math.max(4, (numericVal / scale.ceiling) * 100)) : 0;

          return (
            <div
              key={key}
              className="rounded-xl border border-zinc-800/90 bg-zinc-900/35 hover:bg-zinc-900/60 hover:border-zinc-700/80 p-3.5 transition-colors flex flex-col justify-between gap-2.5"
            >
              {/* Top Row: Pollutant Symbol + Info on Left, Status Dot + Text on Right */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="font-semibold text-xs text-zinc-200 truncate">{item.label}</h3>
                  <span
                    title={item.description}
                    className="cursor-help text-zinc-600 hover:text-zinc-300 transition-colors inline-flex items-center flex-shrink-0"
                    aria-label={`Info about ${item.label}`}
                  >
                    <Info className="w-3 h-3" />
                  </span>
                </div>

                <span className={`inline-flex items-center gap-1 text-[10px] font-medium flex-shrink-0 ${style.textClass}`}>
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: style.dot }}
                  />
                  {style.text}
                </span>
              </div>

              {/* Middle Row: Value & Unit */}
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-semibold text-zinc-50 font-mono tabular-nums tracking-tight">
                  {item.value !== null ? item.value : '--'}
                </span>
                <span className="text-[11px] text-zinc-500 font-mono">
                  {item.unit}
                </span>
              </div>

              {/* Bottom Row: Micro Concentration Gauge & WHO Baseline */}
              <div className="space-y-1">
                <div className="h-1 w-full bg-zinc-800/90 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: style.dot,
                    }}
                  />
                </div>
                {scale.refLabel && (
                  <div className="text-[10px] text-zinc-500 font-mono tabular-nums">
                    {scale.refLabel}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
