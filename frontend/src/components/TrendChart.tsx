import React, { useState, useEffect } from 'react';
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

const edgeThresholdLabel = (label: string, color: string, dy: number = 0) => ({ viewBox }: any) => {
  const x = (viewBox?.width ?? 0) + (viewBox?.x ?? 0) + 8;
  const y = (viewBox?.y ?? 0) + ((viewBox?.height ?? 0) / 2) + dy;
  return (
    <text
      x={x}
      y={y}
      fill={color}
      fontSize={11}
      fontWeight={500}
      dominantBaseline="middle"
    >
      {label}
    </text>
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
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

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

  const lastObsIndex = trends.reduce((lastIdx, pt, idx) => (!pt.is_forecast ? idx : lastIdx), -1);
  const lastObsPoint = lastObsIndex >= 0 ? trends[lastObsIndex] : null;
  const chartData = prepareTrendChartData(trends, metric);

  const dataLineColor = metric === 'pm2_5' ? '#2dd4bf' : '#f59e0b';
  const safeDy = roundedMax >= 150 ? 6 : 0;
  const cautionDy = roundedMax >= 150 ? -6 : 0;

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const point = payload[0].payload;
      const isForecast = !!point.is_forecast;

      return (
        <div className="bg-[#191b1f] border border-white/[0.1] p-3 rounded-lg shadow-[0_12px_32px_rgba(0,0,0,0.6)] text-xs space-y-2 min-w-[175px]">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-1.5">
            <span className="font-medium text-[#b4b4bc] font-mono">
              {point.label || point.time.replace('T', ' ')}
            </span>
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded-md ${
                isForecast
                  ? 'bg-zinc-800 text-[#b4b4bc]'
                  : 'bg-[#2dd4bf]/15 text-[#2dd4bf]'
              }`}
            >
              {isForecast ? 'Projection' : 'Observed'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-[#8e8e98]">PM2.5</span>
            <span className="font-medium text-[#f4f4f5] font-mono tabular-nums">
              {point.pm2_5 != null ? `${point.pm2_5} µg/m³` : '—'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-[#8e8e98]">US AQI</span>
            <span className="font-medium text-[#f4f4f5] font-mono tabular-nums">
              {point.us_aqi != null ? point.us_aqi : '—'}
            </span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="h-full p-5 sm:p-6 flex flex-col justify-between space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[#f4f4f5]">
            7-Day Historical Trends
          </h2>
          <p className="text-xs text-[#8e8e98] mt-1">
            Hourly atmospheric observations &amp; short-range trajectory
          </p>
        </div>

        {/* Clean Segmented Toggle */}
        <div className="inline-flex rounded-lg bg-[#0e0f11] p-1 border border-white/[0.08] text-xs self-start sm:self-auto">
          <button
            onClick={() => setMetric('pm2_5')}
            className={`px-3 py-1 rounded-md transition-colors duration-150 font-medium ${
              metric === 'pm2_5'
                ? 'bg-[#23252a] text-[#f4f4f5]'
                : 'text-[#8e8e98] hover:text-[#b4b4bc]'
            }`}
          >
            PM2.5 (µg/m³)
          </button>
          <button
            onClick={() => setMetric('us_aqi')}
            className={`px-3 py-1 rounded-md transition-colors duration-150 font-medium ${
              metric === 'us_aqi'
                ? 'bg-[#23252a] text-[#f4f4f5]'
                : 'text-[#8e8e98] hover:text-[#b4b4bc]'
            }`}
          >
            US AQI
          </button>
        </div>
      </div>

      {/* Inline KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-3 border-y border-white/[0.08] py-3 sm:divide-x sm:divide-white/[0.08]">
        <div className="sm:pr-3">
          <span className="text-xs text-[#8e8e98] block">24h hist avg</span>
          <span className="text-sm font-medium text-[#f4f4f5] font-mono tabular-nums mt-0.5 block">
            {last24hAvg.toFixed(1)} <span className="text-xs text-[#8e8e98] font-normal">µg/m³</span>
          </span>
        </div>
        <div className="sm:px-3">
          <span className="text-xs text-[#8e8e98] block">7-day range</span>
          <span className="text-sm font-medium text-[#f4f4f5] font-mono tabular-nums mt-0.5 block">
            {stats.min_pm25}–{stats.max_pm25}
          </span>
        </div>
        <div className="sm:px-3">
          <span className="text-xs text-[#8e8e98] block">7-day mean</span>
          <span className="text-sm font-medium text-[#f4f4f5] font-mono tabular-nums mt-0.5 block">
            {stats.avg_pm25} <span className="text-xs text-[#8e8e98] font-normal">µg/m³</span>
          </span>
        </div>
        <div className="sm:pl-3">
          <span className="text-xs text-[#8e8e98] block">Peak AQI today</span>
          <span className="text-sm font-medium text-amber-400 font-mono tabular-nums mt-0.5 block">
            {highestAqiOfDay?.val ?? '--'}
            {highestAqiOfDay?.time && (
              <span className="text-xs text-[#8e8e98] font-normal ml-1.5">
                ({highestAqiOfDay.time})
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Recharts Canvas */}
      <div className="h-[220px] sm:h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={isMobile ? { top: 12, right: 44, left: -18, bottom: 4 } : { top: 14, right: 86, left: -12, bottom: 4 }}
          >
            <defs>
              <linearGradient id="trendAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={dataLineColor} stopOpacity={0.16} />
                <stop offset="95%" stopColor={dataLineColor} stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
            <XAxis
              dataKey="time"
              stroke="#52525b"
              tick={{ fontSize: 11, fill: '#8e8e98' }}
              tickLine={false}
              interval={Math.max(1, Math.floor(trends.length / (isMobile ? 4 : 7)))}
              minTickGap={isMobile ? 40 : 52}
              tickFormatter={formatTrendDate}
              padding={{ left: 8, right: 8 }}
            />
            <YAxis
              stroke="#52525b"
              tick={{ fontSize: 11, fill: '#8e8e98' }}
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
                  stroke="#4cc38a"
                  strokeOpacity={0.75}
                  strokeWidth={1.5}
                  label={edgeThresholdLabel(isMobile ? '15' : 'Safe 15', '#4cc38a', safeDy)}
                />
                <ReferenceLine
                  y={35.5}
                  stroke="#f59e0b"
                  strokeOpacity={0.75}
                  strokeWidth={1.5}
                  label={edgeThresholdLabel(isMobile ? '35.5' : 'Caution 35.5', '#f59e0b', cautionDy)}
                />
              </>
            )}

            {lastObsPoint && (
              <ReferenceLine
                x={lastObsPoint.time}
                stroke="#8e8e98"
                strokeWidth={1}
                strokeDasharray="3 3"
                label={{ value: 'Now', fill: '#b4b4bc', fontSize: 11, position: 'insideTopLeft' }}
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
              activeDot={{ r: 4, fill: dataLineColor, stroke: '#0e0f11', strokeWidth: 2 }}
            />

            <Line
              type="monotone"
              dataKey="forecast_val"
              name={metric === 'pm2_5' ? 'Forecast PM2.5' : 'Forecast AQI'}
              stroke="#b4b4bc"
              strokeWidth={1.75}
              strokeDasharray="4 4"
              dot={false}
              activeDot={{ r: 4, fill: '#b4b4bc', stroke: '#0e0f11', strokeWidth: 2 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Clean Legend */}
      <div className="flex items-center justify-center gap-5 text-xs text-[#8e8e98] pt-1 flex-wrap">
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-0.5 rounded" style={{ backgroundColor: dataLineColor }} />
          Observed ({metric === 'pm2_5' ? 'PM2.5' : 'US AQI'})
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 border-t border-dashed border-[#b4b4bc]" />
          Projection
        </span>
        {metric === 'pm2_5' && (
          <>
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-0.5 bg-[#4cc38a]" />
              WHO Safe (15)
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-0.5 bg-amber-500" />
              EPA Caution (35.5)
            </span>
          </>
        )}
      </div>
    </div>
  );
};
