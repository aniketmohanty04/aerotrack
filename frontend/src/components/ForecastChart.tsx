import React from 'react';
import {
  ResponsiveContainer,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Area,
  ComposedChart,
  ReferenceLine,
} from 'recharts';
import { ForecastData } from '../types';
import { AlertTriangle } from 'lucide-react';

interface ForecastChartProps {
  data?: ForecastData | null;
  isLoading?: boolean;
  error?: string | null;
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

export const ForecastChart: React.FC<ForecastChartProps> = ({ data, isLoading, error }) => {
  if (isLoading) {
    return (
      <div className="h-[440px] rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5 flex flex-col justify-between animate-pulse">
        <div className="flex justify-between items-center">
          <div className="space-y-2">
            <div className="h-4 w-44 bg-zinc-800 rounded" />
            <div className="h-3 w-64 bg-zinc-800/70 rounded" />
          </div>
          <div className="h-6 w-28 bg-zinc-800 rounded-md" />
        </div>
        <div className="grid grid-cols-4 gap-3 py-2 border-y border-zinc-800/70">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-1.5">
              <div className="h-2.5 w-16 bg-zinc-800 rounded" />
              <div className="h-4 w-12 bg-zinc-800/80 rounded" />
            </div>
          ))}
        </div>
        <div className="h-[240px] w-full bg-zinc-800/30 rounded-lg" />
        <div className="h-3 w-64 bg-zinc-800/50 rounded mx-auto" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="h-[440px] rounded-xl border border-zinc-800/90 bg-zinc-900/40 flex flex-col items-center justify-center text-center p-6 space-y-3">
        <div className="w-10 h-10 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-400">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <div className="space-y-1 max-w-md">
          <h3 className="text-sm font-semibold text-zinc-200">
            Forecast Unavailable
          </h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {error || 'Historical air quality observations are unavailable or insufficient for this location.'}
          </p>
        </div>
      </div>
    );
  }

  const { forecast, forecast_average, forecast_min, forecast_max, current_pm25, days_trained, training_samples } = data;

  const allYValues: number[] = [15];
  const lowerBounds: number[] = [];
  const upperBounds: number[] = [];

  forecast.forEach((pt) => {
    if (typeof pt.predicted_pm25 === 'number' && !isNaN(pt.predicted_pm25)) {
      allYValues.push(pt.predicted_pm25);
    }
    if (typeof pt.lower_bound === 'number' && !isNaN(pt.lower_bound)) {
      allYValues.push(pt.lower_bound);
      lowerBounds.push(pt.lower_bound);
    }
    if (typeof pt.upper_bound === 'number' && !isNaN(pt.upper_bound)) {
      allYValues.push(pt.upper_bound);
      upperBounds.push(pt.upper_bound);
    }
  });

  const p10Min = lowerBounds.length ? Math.min(...lowerBounds) : forecast_min;
  const p90Max = upperBounds.length ? Math.max(...upperBounds) : forecast_max;

  const dataMax = Math.max(...allYValues);
  const roundedMax = Math.max(40, Math.ceil(dataMax + 15));

  let step = 20;
  if (roundedMax <= 50) {
    step = 10;
  } else if (roundedMax <= 100) {
    step = 20;
  } else if (roundedMax <= 160) {
    step = 25;
  } else {
    step = 50;
  }

  const yTicks: number[] = [];
  for (let val = 0; val <= roundedMax; val += step) {
    yTicks.push(val);
  }

  const predValues = forecast
    .map((f) => f.predicted_pm25)
    .filter((v): v is number => typeof v === 'number' && !isNaN(v));
  const minPred = predValues.length ? Math.min(...predValues) : current_pm25;
  const maxPred = predValues.length ? Math.max(...predValues) : current_pm25;
  const predRange = maxPred - minPred;
  const firstPred = predValues[0] ?? current_pm25;
  const lastPred = predValues[predValues.length - 1] ?? current_pm25;

  let trajectoryText = 'Stable';
  let trajectoryColor = 'text-zinc-300';
  if (predRange < 3) {
    trajectoryText = 'Stable';
    trajectoryColor = 'text-teal-400';
  } else if (lastPred > firstPred) {
    trajectoryText = 'Rising';
    trajectoryColor = 'text-rose-400';
  } else if (lastPred < firstPred) {
    trajectoryText = 'Improving';
    trajectoryColor = 'text-emerald-400';
  }

  const formatAxisTick = (tickVal: string) => {
    if (!tickVal || tickVal === 'Now') return 'Now';
    if (tickVal.includes('T')) {
      const timePart = tickVal.split('T')[1]?.split('+')[0]?.split('Z')[0];
      const [hStr] = (timePart || '').split(':');
      const h = parseInt(hStr, 10);
      if (!isNaN(h)) {
        const ampm = h >= 12 ? 'PM' : 'AM';
        const h12 = h % 12 || 12;
        return `${h12} ${ampm}`;
      }
    }
    const match = tickVal.match(/^(\d{1,2}):\d{2}\s*(AM|PM)$/i);
    if (match) {
      const h = parseInt(match[1], 10);
      return `${h} ${match[2]}`;
    }
    return tickVal;
  };

  const safeDisplayTime = (val?: string) => {
    if (!val || val === 'Now') return 'Now';
    if (val.includes('T')) {
      const timePart = val.split('T')[1]?.split('+')[0]?.split('Z')[0];
      const parts = (timePart || '').split(':');
      if (parts && parts.length >= 2) {
        const h = parseInt(parts[0], 10);
        const ampm = h >= 12 ? 'PM' : 'AM';
        const h12 = h % 12 || 12;
        return `${h12}:00 ${ampm}`;
      }
    }
    return val;
  };

  const nowPoint = {
    step: 0,
    time: data.current_time || new Date().toISOString(),
    display_time: 'Now',
    display_date: 'Today',
    predicted_pm25: current_pm25,
    lower_bound: current_pm25,
    upper_bound: current_pm25,
    confidence_range: [current_pm25, current_pm25],
    is_now: true,
  };

  const chartData = [
    nowPoint,
    ...forecast.map((pt) => ({
      ...pt,
      display_time: safeDisplayTime(pt.display_time),
      confidence_range: [pt.lower_bound, pt.upper_bound],
      is_now: false,
    })),
  ];

  const isConformal = data.interval_method === 'split_conformal_prediction';

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const point = payload[0].payload;
      return (
        <div className="bg-[#111114] border border-zinc-800 p-3 rounded-lg shadow-xl text-xs space-y-1.5 min-w-[175px]">
          <p className="text-zinc-400 text-[11px] font-mono border-b border-zinc-800/80 pb-1">
            {point.display_date} · {point.display_time}
          </p>
          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">Expected PM2.5</span>
            <span className="font-semibold text-teal-400 font-mono tabular-nums">
              {point.predicted_pm25} µg/m³
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">{isConformal ? '90% Interval' : 'Range'}</span>
            <span className="text-zinc-200 font-mono tabular-nums">
              {point.lower_bound}–{point.upper_bound}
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
            24-Hour PM2.5 Forecast
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            {data.data_source === 'live_open_meteo'
              ? 'Open-Meteo CAMS atmospheric model · 90% uncertainty band'
              : `XGBoost autoregressive rollout · ${days_trained}d (${training_samples} samples)`}
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-md bg-zinc-950 text-zinc-300 border border-zinc-800 self-start sm:self-auto">
          <span className="w-1.5 h-1.5 rounded-full bg-teal-400" />
          {data.data_source === 'live_open_meteo' ? 'Numerical CAMS' : 'Conformal XGBoost'}
        </span>
      </div>

      {/* Inline KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-2 border-y border-zinc-800/80 py-2.5 sm:divide-x sm:divide-zinc-800/80">
        <div className="sm:pr-3">
          <span className="text-[11px] text-zinc-500 block">Current PM2.5</span>
          <span className="text-sm font-semibold text-zinc-100 font-mono tabular-nums">
            {current_pm25} <span className="text-[10px] text-zinc-500 font-normal">µg/m³</span>
          </span>
        </div>
        <div className="sm:px-3">
          <span className="text-[11px] text-zinc-500 block">24h Mean</span>
          <span className="text-sm font-semibold text-teal-400 font-mono tabular-nums">
            {forecast_average} <span className="text-[10px] text-zinc-500 font-normal">µg/m³</span>
          </span>
        </div>
        <div className="sm:px-3">
          <span className="text-[11px] text-zinc-500 block">90% Interval</span>
          <span className="text-sm font-semibold text-zinc-100 font-mono tabular-nums">
            {p10Min}–{p90Max}
          </span>
        </div>
        <div className="sm:pl-3">
          <span className="text-[11px] text-zinc-500 block">24h Trajectory</span>
          <span className={`text-sm font-semibold font-mono tabular-nums whitespace-nowrap ${trajectoryColor}`}>
            {trajectoryText} <span className="text-xs font-normal opacity-80">({lastPred - firstPred >= 0 ? '+' : ''}{(lastPred - firstPred).toFixed(1)})</span>
          </span>
        </div>
      </div>

      {/* Recharts Canvas */}
      <div className="h-[250px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 14, right: 92, left: -10, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
            <XAxis
              dataKey="display_time"
              stroke="#52525b"
              tick={{ fontSize: 11, fill: '#71717a' }}
              tickLine={false}
              tickFormatter={formatAxisTick}
              interval={3}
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
            <ReferenceLine
              x="Now"
              stroke="#71717a"
              strokeWidth={1}
              strokeDasharray="3 3"
              label={{ value: 'Now', fill: '#a1a1aa', fontSize: 10, position: 'insideTopLeft' }}
            />

            {/* Calm Neutral/Teal Confidence Band */}
            <Area
              type="monotone"
              dataKey="confidence_range"
              fill="#14b8a6"
              fillOpacity={0.08}
              stroke="none"
            />
            <Line
              type="monotone"
              dataKey="upper_bound"
              stroke="#14b8a6"
              strokeWidth={1}
              strokeOpacity={0.35}
              strokeDasharray="3 3"
              dot={false}
              activeDot={false}
            />
            <Line
              type="monotone"
              dataKey="lower_bound"
              stroke="#14b8a6"
              strokeWidth={1}
              strokeOpacity={0.35}
              strokeDasharray="3 3"
              dot={false}
              activeDot={false}
            />

            {/* Main Forecast Line */}
            <Line
              type="monotone"
              dataKey="predicted_pm25"
              stroke="#2dd4bf"
              strokeWidth={2}
              dot={{ r: 3, fill: '#2dd4bf', stroke: '#09090b', strokeWidth: 1.5 }}
              activeDot={{ r: 5, fill: '#2dd4bf', stroke: '#ffffff', strokeWidth: 2 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Minimalist Legend */}
      <div className="flex items-center justify-center gap-5 text-[11px] text-zinc-500 pt-1 flex-wrap">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-teal-400 rounded" />
          Predicted PM2.5
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-2 rounded-sm bg-teal-500/20 border border-teal-500/40" />
          {isConformal ? '90% Conformal Band' : 'Estimate Range'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-emerald-500/80" />
          WHO Safe (15)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-amber-500/80" />
          EPA Caution (35.5)
        </span>
      </div>
    </div>
  );
};
