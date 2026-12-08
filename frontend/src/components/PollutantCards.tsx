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
      return { text: 'Good', dot: '#4cc38a', textClass: 'text-[#4cc38a]' };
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
      return { text: 'Normal', dot: '#8e8e98', textClass: 'text-[#8e8e98]' };
  }
};

// WHO Air Quality Guideline reference baselines for analytical comparison
const WHO_GUIDELINES: Record<string, { guideline: number; windowLabel: string }> = {
  pm2_5: { guideline: 15, windowLabel: 'WHO 24h: 15' },
  pm10: { guideline: 45, windowLabel: 'WHO 24h: 45' },
  nitrogen_dioxide: { guideline: 25, windowLabel: 'WHO 24h: 25' },
  sulphur_dioxide: { guideline: 40, windowLabel: 'WHO 24h: 40' },
  ozone: { guideline: 100, windowLabel: 'WHO 8h: 100' },
  carbon_monoxide: { guideline: 4000, windowLabel: 'WHO 24h: 4k' },
};

// Segmented EPA severity bands mapped across normalized visual width
const EPA_BANDS = [
  { max: 50, color: '#4cc38a', flex: 1 },
  { max: 100, color: '#f59e0b', flex: 1 },
  { max: 150, color: '#f97316', flex: 1 },
  { max: 200, color: '#ef4444', flex: 1 },
  { max: 300, color: '#e11d48', flex: 1.5 },
  { max: 500, color: '#991b1b', flex: 1.5 },
];

// Map 0-500 AQI onto the piecewise visual band coordinates (each band corresponds to its flex proportion)
function getAqiMarkerPercent(aqi: number | null): number {
  if (aqi === null || isNaN(aqi)) return 0;
  const clamped = Math.max(0, Math.min(500, aqi));
  const totalFlex = 7; // 1+1+1+1+1.5+1.5
  let prevMax = 0;
  let accumFlex = 0;

  for (const band of EPA_BANDS) {
    if (clamped <= band.max) {
      const bandFraction = (clamped - prevMax) / (band.max - prevMax);
      return ((accumFlex + bandFraction * band.flex) / totalFlex) * 100;
    }
    accumFlex += band.flex;
    prevMax = band.max;
  }
  return 100;
}

const PollutantSkeleton: React.FC = () => {
  return (
    <div className="space-y-4 animate-pulse h-full flex flex-col">
      <div className="rounded-xl border border-white/[0.08] bg-[#151619] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-3 flex-1">
            <div className="h-3.5 w-36 bg-zinc-800 rounded" />
            <div className="flex items-baseline gap-3">
              <div className="h-12 w-20 bg-zinc-800 rounded-lg" />
              <div className="h-6 w-32 bg-zinc-800 rounded-md" />
            </div>
            <div className="h-2 w-full max-w-md bg-zinc-800/80 rounded-full" />
          </div>
          <div className="w-40 h-20 bg-zinc-800/50 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 flex-1">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-white/[0.08] bg-[#151619] p-4 flex flex-col justify-between space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-14 bg-zinc-800 rounded" />
              <div className="h-3 w-12 bg-zinc-800/80 rounded" />
            </div>
            <div className="h-7 w-16 bg-zinc-800 rounded" />
            <div className="h-3 w-24 bg-zinc-800/60 rounded" />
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

  // Identify primary pollutant driver based on highest multiple of WHO 24h/8h guideline
  const dominantPollutant = React.useMemo(() => {
    if (!data?.pollutants) return null;
    let topLabel: string | null = null;
    let topRatio = -1;
    const entries = Object.entries(data.pollutants) as Array<[string, PollutantDetail]>;
    for (const [key, detail] of entries) {
      const ref = WHO_GUIDELINES[key];
      if (ref && detail?.value != null) {
        const ratio = detail.value / ref.guideline;
        if (ratio > topRatio) {
          topRatio = ratio;
          topLabel = detail.label;
        }
      }
    }
    return topLabel ? { label: topLabel, ratio: topRatio } : null;
  }, [data]);

  if (isLoading) {
    return <PollutantSkeleton />;
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-white/[0.08] bg-[#151619] p-8 text-center space-y-4 h-full flex flex-col items-center justify-center">
        <div className="w-10 h-10 rounded-lg bg-[#1d1f24] border border-white/[0.08] flex items-center justify-center text-amber-400">
          <AlertCircle className="w-5 h-5" strokeWidth={1.5} />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-sm font-medium text-[#f4f4f5]">Air Quality Telemetry Unavailable</h3>
          <p className="text-xs text-[#8e8e98] max-w-md mx-auto leading-relaxed">
            Real-time sensor readings could not be retrieved from atmospheric monitoring stations for this location.
          </p>
        </div>
        {onRetry && (
          <button
            onClick={onRetry}
            className="px-4 py-2 rounded-lg text-xs font-medium bg-[#ededed] hover:bg-white text-[#0e0f11] transition-colors inline-flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
            Retry telemetry
          </button>
        )}
      </div>
    );
  }

  const { us_aqi, aqi_info, pollutants } = data;
  const markerPercent = getAqiMarkerPercent(us_aqi);

  const pollutantList: Array<{ key: string; item: PollutantDetail }> = [
    { key: 'pm2_5', item: pollutants.pm2_5 },
    { key: 'pm10', item: pollutants.pm10 },
    { key: 'nitrogen_dioxide', item: pollutants.nitrogen_dioxide },
    { key: 'sulphur_dioxide', item: pollutants.sulphur_dioxide },
    { key: 'ozone', item: pollutants.ozone },
    { key: 'carbon_monoxide', item: pollutants.carbon_monoxide },
  ];

  return (
    <div className="space-y-4 h-full flex flex-col justify-between">
      {/* Flagship Station Readout Card */}
      <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#151619] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] p-5">
        <div
          className="absolute top-0 left-0 bottom-0 w-1"
          style={{ backgroundColor: aqi_info.color }}
        />

        <div className="flex flex-col sm:flex-row sm:items-stretch justify-between gap-5 pl-2">
          <div className="space-y-3 flex-1 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-medium text-[#b4b4bc]">
                US EPA Air Quality Index
              </span>
              {(data.is_capped || data.us_aqi_capped) && (
                <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/30">
                  Capped at 500
                </span>
              )}
            </div>

            <div className="flex items-center gap-4 flex-wrap">
              <span className="text-4xl sm:text-5xl font-semibold tracking-[-0.02em] text-[#f4f4f5] font-mono tabular-nums leading-none">
                {us_aqi ?? 'N/A'}
              </span>
              <span
                className="text-xs font-medium px-3 py-1 rounded-md border"
                style={{
                  backgroundColor: `${aqi_info.color}18`,
                  color: aqi_info.color,
                  borderColor: `${aqi_info.color}40`,
                }}
              >
                {aqi_info.category}
              </span>
            </div>

            <p className="text-xs sm:text-sm text-[#b4b4bc] max-w-lg leading-relaxed">
              {aqi_info.description}
            </p>

            {/* Continuous 0-500 EPA Severity Spectrum Scale */}
            <div className="pt-1 max-w-md space-y-1.5">
              <div className="relative h-2 w-full rounded-full flex overflow-visible gap-0.5">
                {EPA_BANDS.map((band, idx) => (
                  <div
                    key={band.max}
                    style={{ flex: band.flex, backgroundColor: band.color, opacity: 0.78 }}
                    className={`h-full ${idx === 0 ? 'rounded-l-full' : ''} ${
                      idx === EPA_BANDS.length - 1 ? 'rounded-r-full' : ''
                    }`}
                  />
                ))}
                {us_aqi !== null && (
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[#f4f4f5] border-2 border-[#0e0f11] shadow-[0_0_0_1px_rgba(255,255,255,0.4)] transition-[left] duration-300"
                    style={{ left: `${markerPercent}%` }}
                    title={`AQI ${us_aqi}`}
                  />
                )}
              </div>
              <div className="flex justify-between text-xs text-[#8e8e98] font-mono tabular-nums">
                <span>0</span>
                <span>50</span>
                <span>100</span>
                <span>150</span>
                <span>200</span>
                <span>300+</span>
              </div>
            </div>
          </div>

          {/* Right Telemetry Specs Column */}
          <div className="grid grid-cols-2 sm:flex sm:flex-col justify-between gap-3 border-t sm:border-t-0 sm:border-l border-white/[0.08] pt-4 sm:pt-0 sm:pl-5 sm:min-w-[172px]">
            <div>
              <span className="text-xs text-[#8e8e98] block">Peak today</span>
              {highestInfo ? (
                <div className="flex items-baseline gap-2 mt-1">
                  <span
                    className="text-lg font-medium font-mono tabular-nums"
                    style={{ color: highestInfo.aqiInfo.color }}
                  >
                    {highestInfo.highestAqi}
                  </span>
                  <span className="text-xs text-[#8e8e98] font-mono tabular-nums">
                    {highestInfo.formattedTime ? `at ${highestInfo.formattedTime}` : highestInfo.aqiInfo.category}
                  </span>
                </div>
              ) : (
                <span className="text-base font-mono text-[#8e8e98] mt-1 block">--</span>
              )}
            </div>

            {dominantPollutant && (
              <div className="sm:border-t sm:border-white/[0.06] sm:pt-3">
                <span className="text-xs text-[#8e8e98] block">Primary driver</span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-sm font-medium text-[#f4f4f5]">{dominantPollutant.label}</span>
                  <span className="text-xs text-[#8e8e98] font-mono tabular-nums">
                    {dominantPollutant.ratio.toFixed(1)}× WHO
                  </span>
                </div>
              </div>
            )}

            {data.time && (
              <div className="col-span-2 sm:col-span-1 border-t border-white/[0.06] pt-3">
                <span className="text-xs text-[#8e8e98] block">Observed</span>
                <span className="text-xs text-[#b4b4bc] font-mono tabular-nums mt-1 block">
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

      {/* 6-Pollutant Analytical Matrix */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 flex-1">
        {pollutantList.map(({ key, item }) => {
          const style = getRatingStyle(item.rating);
          const ref = WHO_GUIDELINES[key];
          const whoRatio =
            ref && item.value !== null ? (item.value / ref.guideline).toFixed(1) : null;

          return (
            <div
              key={key}
              className="rounded-xl border border-white/[0.08] bg-[#151619] hover:bg-[#1a1c20] hover:border-white/[0.15] p-4 transition-colors duration-150 flex flex-col justify-between gap-3"
            >
              {/* Top Row: Pollutant Label + Info Tooltip + Semantic Status */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="font-medium text-xs text-[#f4f4f5] truncate">{item.label}</h3>
                  <span
                    title={item.description}
                    className="cursor-help text-[#8e8e98] hover:text-[#f4f4f5] transition-colors inline-flex items-center flex-shrink-0"
                    aria-label={`Info about ${item.label}`}
                  >
                    <Info className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </span>
                </div>

                <span className={`inline-flex items-center gap-1.5 text-xs font-medium flex-shrink-0 ${style.textClass}`}>
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: style.dot }}
                  />
                  {style.text}
                </span>
              </div>

              {/* Middle Row: Value & Unit */}
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-medium text-[#f4f4f5] font-mono tabular-nums tracking-tight leading-none">
                  {item.value !== null ? item.value : '--'}
                </span>
                <span className="text-xs text-[#8e8e98] font-mono">
                  {item.unit}
                </span>
              </div>

              {/* Bottom Row: Analytical WHO Guideline Comparison */}
              <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-xs font-mono tabular-nums">
                <span className="text-[#8e8e98] truncate">{ref?.windowLabel || 'Standard'}</span>
                <span className={whoRatio && Number(whoRatio) > 1 ? 'text-[#f4f4f5]' : 'text-[#8e8e98]'}>
                  {whoRatio ? `${whoRatio}×` : '--'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
