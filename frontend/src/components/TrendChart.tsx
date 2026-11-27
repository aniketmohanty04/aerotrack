import React, { useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { TrendData } from '../types';
import { getHighestAqiOfDay, formatHourDisplay } from '../services/openMeteoService';

interface TrendChartProps {
  data: TrendData;
}

const rightEdgeLabel = (title: string, subtitle: string, color: string) => ({ viewBox }: any) => {
  const x = (viewBox?.width ?? 0) + (viewBox?.x ?? 0) + 8;
  const y = (viewBox?.y ?? 0) + ((viewBox?.height ?? 0) / 2);
  return (
    <g>
      <text x={x} y={y - 5} fill={color} fontSize={11} fontWeight={600} dominantBaseline="middle">
        {title}
      </text>
      <text x={x} y={y + 8} fill="#71717a" fontSize={9.5} dominantBaseline="middle">
        {subtitle}
      </text>
    </g>
  );
};

// Pure helper function: compute 24h historical average PM2.5 strictly from observations
export function computeHistorical24hAvg(
  trends: TrendData['trends'],
  backendLast24h?: number,
  fallbackAvg: number = 0
): number {
  if (typeof backendLast24h === 'number') {
    return backendLast24h;
  }
  const historicalObs = trends.filter((p) => !p.is_forecast);
  const last24hHistoricalObs = historicalObs.slice(-24);
  const last24hPm25 = last24hHistoricalObs
    .map((p) => p.pm2_5)
    .filter((v): v is number => typeof v === 'number' && !isNaN(v));

  return last24hPm25.length
    ? last24hPm25.reduce((a, b) => a + b, 0) / last24hPm25.length
    : fallbackAvg;
}

// Pure helper function: prepare composed chart data separating observations and forecasts
export function prepareTrendChartData(
  trends: TrendData['trends'],
  metric: 'pm2_5' | 'us_aqi' = 'pm2_5'
) {
  const lastObsIndex = trends.reduce((lastIdx, pt, idx) => (!pt.is_forecast ? idx : lastIdx), -1);

  return trends.map((pt, idx) => {
    const val = metric === 'pm2_5' ? pt.pm2_5 : pt.us_aqi;
    const isForecast = !!pt.is_forecast;

    return {
      ...pt,
      observed_val: !isForecast ? val : null,
      forecast_val: isForecast || idx === lastObsIndex ? val : null,
      metric_val: val,
    };
  });
}

export const TrendChart: React.FC<TrendChartProps> = ({ data }) => {
  const [metric, setMetric] = useState<'pm2_5' | 'us_aqi'>('pm2_5');
  const { trends, stats } = data;

  const highestAqiOfDay = React.useMemo(() => {
    if (stats.highest_aqi_today !== undefined && stats.highest_aqi_today !== null) {
      return {
        val: stats.highest_aqi_today,
        time: stats.highest_aqi_today_time ? formatHourDisplay(stats.highest_aqi_today_time) : null,
      };
    }
    const computed = getHighestAqiOfDay(data);
    return computed ? { val: computed.highestAqi, time: computed.formattedTime } : null;
  }, [data, stats]);

  const metricValues = trends
    .map((t) => (metric === 'pm2_5' ? t.pm2_5 : t.us_aqi))
    .filter((v): v is number => typeof v === 'number' && !isNaN(v));

  const dataMax = metricValues.length ? Math.max(...metricValues) : 50;
  const effectiveMax = metric === 'pm2_5' ? Math.max(15, dataMax) : Math.max(50, dataMax);
  const roundedMax = Math.max(50, Math.ceil(effectiveMax / 50) * 50);

  let step = 50;
  if (roundedMax === 50) {
    step = 10;
  } else if (roundedMax === 100) {
    step = 25;
  } else if (roundedMax <= 250) {
    step = 50;
  } else {
    step = Math.ceil(roundedMax / 5 / 50) * 50;
  }

  const yTicks: number[] = [];
  for (let val = 0; val <= roundedMax; val += step) {
    yTicks.push(val);
  }

  const last24hAvg = computeHistorical24hAvg(trends, stats.last_24h_avg_pm25, stats.avg_pm25);

  const formatTrendDate = (timeStr: string) => {
    try {
      const d = new Date(timeStr);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }
    } catch {}
    return timeStr.slice(5, 10);
  };

  const dayInterval = Math.max(1, Math.round(trends.length / 7) - 1);
  const lastObsIndex = trends.reduce((lastIdx, pt, idx) => (!pt.is_forecast ? idx : lastIdx), -1);
  const lastObsPoint = lastObsIndex >= 0 ? trends[lastObsIndex] : null;
  const chartData = prepareTrendChartData(trends, metric);

  const dataLineColor = metric === 'pm2_5' ? '#14b8a6' : '#f59e0b';

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const point = payload[0].payload;
      const isForecast = !!point.is_forecast;

      return (
        <div className="bg-[#111114] border border-zinc-800 p-3 rounded-lg shadow-xl text-xs space-y-1.5 min-w-[165px]">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-800/80 pb-1.5">
            <span className="font-medium text-zinc-300 font-mono text-[11px]">
              {point.label || point.time.replace('T', ' ')}
            </span>
            <span
              className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                isForecast
                  ? 'bg-zinc-800 text-zinc-300'
                  : 'bg-teal-500/15 text-teal-300'
              }`}
            >
              {isForecast ? 'Forecast' : 'Observed'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">PM2.5</span>
            <span className="font-semibold text-zinc-100 font-mono tabular-nums">
              {point.pm2_5 != null ? `${point.pm2_5} µg/m³` : '—'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">US AQI</span>
            <span className="font-semibold text-zinc-100 font-mono tabular-nums">
              {point.us_aqi != null ? point.us_aqi : '—'}
            </span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5 space-y-4">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-zinc-100">
            7-Day Historical Trends
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Hourly observations &amp; short-range trajectory · Open-Meteo
          </p>
        </div>

        {/* Clean Segmented Toggle */}
        <div className="inline-flex rounded-lg bg-[#09090b] p-0.5 border border-zinc-800 text-xs self-start sm:self-auto">
          <button
            onClick={() => setMetric('pm2_5')}
            className={`px-3 py-1 rounded-md transition-colors font-medium ${
              metric === 'pm2_5'
                ? 'bg-zinc-800 text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            PM2.5 (µg/m³)
          </button>
          <button
            onClick={() => setMetric('us_aqi')}
            className={`px-3 py-1 rounded-md transition-colors font-medium ${
              metric === 'us_aqi'
                ? 'bg-zinc-800 text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            US AQI
          </button>
        </div>
      </div>

      {/* Inline KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-2 border-y border-zinc-800/80 py-2.5 sm:divide-x sm:divide-zinc-800/80">
        <div className="sm:pr-3">
          <span className="text-[11px] text-zinc-500 block">24h Hist Avg</span>
          <span className="text-sm font-semibold text-zinc-100 font-mono tabular-nums">
            {last24hAvg.toFixed(1)} <span className="text-[10px] text-zinc-500 font-normal">µg/m³</span>
          </span>
        </div>
        <div className="sm:px-3">
          <span className="text-[11px] text-zinc-500 block">7-Day Range</span>
          <span className="text-sm font-semibold text-zinc-100 font-mono tabular-nums">
            {stats.min_pm25}–{stats.max_pm25}
          </span>
        </div>
        <div className="sm:px-3">
          <span className="text-[11px] text-zinc-500 block">7-Day Mean</span>
          <span className="text-sm font-semibold text-zinc-100 font-mono tabular-nums">
            {stats.avg_pm25} <span className="text-[10px] text-zinc-500 font-normal">µg/m³</span>
          </span>
        </div>
        <div className="sm:pl-3">
          <span className="text-[11px] text-zinc-500 block">Peak AQI Today</span>
          <span className="text-sm font-semibold text-amber-400 font-mono tabular-nums">
            {highestAqiOfDay?.val ?? '--'}
            {highestAqiOfDay?.time && (
              <span className="text-[10px] text-zinc-500 font-normal ml-1">
                ({highestAqiOfDay.time})
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Recharts Canvas */}
      <div className="h-[250px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 14, right: 92, left: -10, bottom: 4 }}>
            <defs>
              <linearGradient id="trendAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={dataLineColor} stopOpacity={0.14} />
                <stop offset="95%" stopColor={dataLineColor} stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
            <XAxis
              dataKey="time"
              stroke="#52525b"
              tick={{ fontSize: 11, fill: '#71717a' }}
              tickLine={false}
              interval={dayInterval}
              tickFormatter={formatTrendDate}
              padding={{ left: 8, right: 8 }}
            />
            <YAxis
              stroke="#52525b"
              tick={{ fontSize: 11, fill: '#71717a' }}
              tickLine={false}
              axisLine={false}
              domain={[0, roundedMax]}
              ticks={yTicks}
            />
            <Tooltip content={<CustomTooltip />} />

            {metric === 'pm2_5' && (
              <>
                <ReferenceLine
                  y={15}
                  stroke="#10b981"
                  strokeOpacity={0.7}
                  strokeWidth={1.5}
                  label={rightEdgeLabel('Safe 15', 'WHO 24h', '#10b981')}
                />
                <ReferenceLine
                  y={35.5}
                  stroke="#f59e0b"
                  strokeOpacity={0.7}
                  strokeWidth={1.5}
                  label={rightEdgeLabel('Caution 35.5', 'EPA USG', '#f59e0b')}
                />
              </>
            )}

            {lastObsPoint && (
              <ReferenceLine
                x={lastObsPoint.time}
                stroke="#71717a"
                strokeWidth={1}
                strokeDasharray="3 3"
                label={{ value: 'Now', fill: '#a1a1aa', fontSize: 10, position: 'insideTopLeft' }}
              />
            )}

            <Area
              type="monotone"
              dataKey="observed_val"
              fill="url(#trendAreaFill)"
              stroke="none"
            />

            <Line
              type="monotone"
              dataKey="observed_val"
              name={metric === 'pm2_5' ? 'Observed PM2.5' : 'Observed AQI'}
              stroke={dataLineColor}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: dataLineColor, stroke: '#09090b', strokeWidth: 2 }}
            />

            <Line
              type="monotone"
              dataKey="forecast_val"
              name={metric === 'pm2_5' ? 'Forecast PM2.5' : 'Forecast AQI'}
              stroke="#a1a1aa"
              strokeWidth={1.75}
              strokeDasharray="4 4"
              dot={false}
              activeDot={{ r: 4, fill: '#a1a1aa', stroke: '#09090b', strokeWidth: 2 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Minimalist Legend */}
      <div className="flex items-center justify-center gap-5 text-[11px] text-zinc-500 pt-1 flex-wrap">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 rounded" style={{ backgroundColor: dataLineColor }} />
          Observed ({metric === 'pm2_5' ? 'PM2.5' : 'US AQI'})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 border-t border-dashed border-zinc-400" />
          Projection
        </span>
        {metric === 'pm2_5' && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-emerald-500/80" />
              WHO Safe (15)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-amber-500/80" />
              EPA Caution (35.5)
            </span>
          </>
        )}
      </div>
    </div>
  );
};
