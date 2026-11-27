import React from 'react';
import { AirQualityData, PollutantDetail, TrendData } from '../types';
import { Wind, ShieldAlert, Activity, Flame, Droplets, Sun, Gauge, Info, AlertCircle, RefreshCw } from 'lucide-react';
import { getHighestAqiOfDay, formatHourDisplay, getAqiCategory } from '../services/openMeteoService';

interface PollutantCardsProps {
  data?: AirQualityData | null;
  trends?: TrendData | null;
  isLoading?: boolean;
  onRetry?: () => void;
}

const getRatingBadge = (rating: PollutantDetail['rating']) => {
  switch (rating) {
    case 'good':
      return { text: 'Good', dot: 'bg-emerald-400', badge: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' };
    case 'moderate':
      return { text: 'Moderate', dot: 'bg-amber-400', badge: 'bg-amber-500/10 text-amber-300 border-amber-500/30' };
    case 'unhealthy_sensitive':
      return { text: 'Unhealthy (SG)', dot: 'bg-orange-400', badge: 'bg-orange-500/10 text-orange-300 border-orange-500/30' };
    case 'unhealthy':
      return { text: 'Unhealthy', dot: 'bg-red-400', badge: 'bg-red-500/10 text-red-300 border-red-500/30' };
    case 'very_unhealthy':
      return { text: 'Very Unhealthy', dot: 'bg-purple-400', badge: 'bg-purple-500/10 text-purple-300 border-purple-500/30' };
    case 'hazardous':
      return { text: 'Hazardous', dot: 'bg-rose-500', badge: 'bg-rose-500/10 text-rose-200 border-rose-500/30' };
    default:
      return { text: 'Normal', dot: 'bg-slate-400', badge: 'bg-slate-800 text-slate-300 border-slate-700' };
  }
};

const getPollutantIcon = (key: string) => {
  switch (key) {
    case 'pm2_5':
      return <Activity className="w-4 h-4" />;
    case 'pm10':
      return <Wind className="w-4 h-4" />;
    case 'nitrogen_dioxide':
      return <Flame className="w-4 h-4" />;
    case 'sulphur_dioxide':
      return <Droplets className="w-4 h-4" />;
    case 'ozone':
      return <Sun className="w-4 h-4" />;
    case 'carbon_monoxide':
      return <Gauge className="w-4 h-4" />;
    default:
      return <Wind className="w-4 h-4" />;
  }
};

const PollutantSkeleton: React.FC = () => {
  return (
    <div className="space-y-4 animate-pulse">
      {/* Primary AQI Highlight Header Skeleton */}
      <div className="rounded-2xl border-2 border-slate-800 bg-slate-900/60 p-6 shadow-xl backdrop-blur-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-slate-800"></div>
              <div className="h-3 w-36 bg-slate-800 rounded"></div>
            </div>
            <div className="flex items-baseline gap-3">
              <div className="h-12 w-24 bg-slate-800 rounded-xl"></div>
              <div className="h-7 w-28 bg-slate-800 rounded-lg"></div>
            </div>
            <div className="h-4 w-72 bg-slate-800/80 rounded"></div>
          </div>
          <div className="flex gap-3 border-t md:border-t-0 md:border-l border-slate-800/80 pt-3 md:pt-0 md:pl-6">
            <div className="bg-slate-950/80 px-4 py-3 rounded-2xl border border-slate-800/80 w-28 space-y-2">
              <div className="h-2.5 w-12 bg-slate-800 rounded mx-auto"></div>
              <div className="h-6 w-10 bg-slate-800 rounded mx-auto"></div>
            </div>
            <div className="bg-slate-950/80 px-4 py-3 rounded-2xl border border-slate-800/80 w-36 space-y-2">
              <div className="h-2.5 w-16 bg-slate-800 rounded mx-auto"></div>
              <div className="h-6 w-14 bg-slate-800 rounded mx-auto"></div>
            </div>
          </div>
        </div>
      </div>

      {/* Grid of 6 Pollutant Skeleton Cards */}
      <div
        className="grid gap-3.5 w-full"
        style={{
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          maxWidth: '100%',
          overflow: 'hidden',
        }}
      >
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="rounded-2xl border-2 border-slate-800/80 bg-slate-900/40 p-4 shadow-lg backdrop-blur-md flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-slate-800"></div>
                <div className="h-4 w-14 bg-slate-800 rounded"></div>
              </div>
              <div className="h-4 w-14 bg-slate-800 rounded-md"></div>
            </div>
            <div className="h-3 w-32 bg-slate-800/60 rounded mt-2.5"></div>
            <div className="flex items-baseline gap-2 mt-2">
              <div className="h-7 w-16 bg-slate-800 rounded-lg"></div>
              <div className="h-3 w-8 bg-slate-800/60 rounded"></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const PollutantCards: React.FC<PollutantCardsProps> = ({ data, trends, isLoading, onRetry }) => {
  if (isLoading) {
    return <PollutantSkeleton />;
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 shadow-xl backdrop-blur-xl text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-white">Air Quality Telemetry Unavailable</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Real-time sensor readings could not be retrieved from atmospheric monitoring stations for this location. Please check your connection or select another location on the map.
          </p>
        </div>
        {onRetry && (
          <button
            onClick={onRetry}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white transition-all shadow-md inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Telemetry
          </button>
        )}
      </div>
    );
  }

  const { us_aqi, aqi_info, pollutants } = data;

  // Determine highest AQI of the day recorded
  const highestInfo = React.useMemo(() => {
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
    return getHighestAqiOfDay(trends, us_aqi, data.time);
  }, [data, trends, us_aqi]);

  const pollutantList: Array<{ key: string; item: PollutantDetail }> = [
    { key: 'pm2_5', item: pollutants.pm2_5 },
    { key: 'pm10', item: pollutants.pm10 },
    { key: 'nitrogen_dioxide', item: pollutants.nitrogen_dioxide },
    { key: 'sulphur_dioxide', item: pollutants.sulphur_dioxide },
    { key: 'ozone', item: pollutants.ozone },
    { key: 'carbon_monoxide', item: pollutants.carbon_monoxide },
  ];

  return (
    <div className="space-y-4">
      {/* Primary AQI Highlight Header Card */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl backdrop-blur-xl transition-all">
        {/* Subtle Category Accent Bar */}
        <div
          className="absolute top-0 left-0 right-0 h-[3px]"
          style={{ backgroundColor: aqi_info.color }}
        />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <div
                className="p-1.5 rounded-lg border flex items-center justify-center"
                style={{
                  backgroundColor: `${aqi_info.color}15`,
                  borderColor: `${aqi_info.color}35`,
                  color: aqi_info.color,
                }}
              >
                <ShieldAlert className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold tracking-wider uppercase text-slate-300">
                Air Quality Index (AQI)
              </span>
              {data.time && (
                <span className="text-[10px] font-medium text-slate-400 bg-slate-950/80 px-2 py-0.5 rounded border border-slate-800 ml-2">
                  Observed: {new Date(data.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })}
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-3">
              <span className="text-5xl font-extrabold tracking-tight text-white">
                {us_aqi ?? 'N/A'}
              </span>
              <span
                className="text-sm font-bold px-3 py-1 rounded-lg"
                style={{
                  backgroundColor: `${aqi_info.color}20`,
                  color: aqi_info.color,
                  border: `1px solid ${aqi_info.color}40`
                }}
              >
                {aqi_info.category}
              </span>
              {(data.is_capped || data.us_aqi_capped) && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
                  EPA Scale Max (Capped at 500)
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
              {aqi_info.description}
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 border-t md:border-t-0 md:border-l border-slate-800/80 pt-4 md:pt-0 md:pl-6">
            {/* Current AQI Instrument */}
            <div
              className="bg-slate-950/80 rounded-xl border border-slate-800/90 px-4 py-3 text-center transition-all shadow-sm min-w-[140px] flex flex-col justify-center"
              title={`Current Air Quality Index: ${us_aqi ?? '--'} (${aqi_info.category})`}
            >
              <div
                className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: aqi_info.color }}
              >
                <Activity className="w-3.5 h-3.5" style={{ color: aqi_info.color }} />
                <span>Current AQI</span>
              </div>
              <div className="flex items-baseline justify-center gap-2 mt-1">
                <span
                  className="text-2xl font-bold tracking-tight"
                  style={{ color: aqi_info.color }}
                >
                  {us_aqi ?? '--'}
                </span>
                <span
                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                  style={{
                    backgroundColor: `${aqi_info.color}20`,
                    color: aqi_info.color,
                    border: `1px solid ${aqi_info.color}40`,
                  }}
                >
                  {aqi_info.category}
                </span>
              </div>
              <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                Live sensor
              </span>
            </div>

            {/* Peak AQI Today Instrument */}
            {highestInfo ? (
              <div
                className="bg-slate-950/80 rounded-xl border border-slate-800/90 px-4 py-3 text-center transition-all shadow-sm min-w-[140px] flex flex-col justify-center"
                title={`Highest AQI recorded today: ${highestInfo.highestAqi} (${highestInfo.aqiInfo.category})`}
              >
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <span>Peak Today</span>
                </div>
                <div className="flex items-baseline justify-center gap-2 mt-1">
                  <span
                    className="text-2xl font-bold tracking-tight"
                    style={{ color: highestInfo.aqiInfo.color }}
                  >
                    {highestInfo.highestAqi}
                  </span>
                  <span
                    className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                    style={{
                      backgroundColor: `${highestInfo.aqiInfo.color}20`,
                      color: highestInfo.aqiInfo.color,
                      border: `1px solid ${highestInfo.aqiInfo.color}40`,
                    }}
                  >
                    {highestInfo.aqiInfo.category}
                  </span>
                </div>
                {highestInfo.formattedTime && (
                  <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                    at {highestInfo.formattedTime}
                  </span>
                )}
              </div>
            ) : (
              <div className="bg-slate-950/80 px-4 py-3 rounded-xl border border-slate-800/90 text-center min-w-[140px] flex flex-col justify-center">
                <span className="text-[11px] text-slate-400 block uppercase font-semibold tracking-wider flex items-center justify-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-slate-500" /> Peak Today
                </span>
                <span className="text-2xl font-bold text-slate-400 mt-1">--</span>
                <span className="text-[10px] text-slate-500 block mt-0.5">Recorded peak</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Grid of Pollutant Cards with Uniform Slate Styling */}
      <div
        className="grid gap-3.5 w-full"
        style={{
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          maxWidth: '100%',
          overflow: 'hidden',
        }}
      >
        {pollutantList.map(({ key, item }) => {
          const badge = getRatingBadge(item.rating);

          return (
            <div
              key={key}
              className="rounded-xl border border-slate-800/80 bg-slate-900/50 hover:bg-slate-900/80 hover:border-slate-700/80 p-4 transition-all flex flex-col justify-between shadow-sm"
            >
              {/* Header row: Icon + Label + Info on Left, Badge on Right */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 rounded-lg bg-slate-800/80 border border-slate-700/60 text-slate-300 flex-shrink-0">
                    {getPollutantIcon(key)}
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h3 className="font-semibold text-sm text-white whitespace-nowrap">{item.label}</h3>
                    <span
                      title={item.description}
                      className="cursor-help text-slate-400 hover:text-cyan-400 transition-colors inline-flex items-center flex-shrink-0"
                      aria-label={`Info about ${item.label}`}
                    >
                      <Info className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>

                <span className={`inline-flex items-center gap-1.5 text-[10px] uppercase font-bold px-2 py-0.5 rounded-md border flex-shrink-0 whitespace-nowrap ${badge.badge}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}></span>
                  {badge.text}
                </span>
              </div>

              {/* Sub-label: Atmospheric Concentration on its own row across full card width */}
              <div className="text-[11px] text-slate-400 font-medium mt-2 whitespace-nowrap">
                Atmospheric Concentration
              </div>

              {/* Value and Unit row */}
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  {item.value !== null ? item.value : '--'}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  {item.unit}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
