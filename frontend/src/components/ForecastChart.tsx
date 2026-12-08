import React, { useState, useEffect } from 'react';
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

export const ForecastChart: React.FC<ForecastChartProps> = ({ data, isLoading, error }) => {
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

  if (isLoading) {
    return (
      <div className="h-[420px] p-5 sm:p-6 flex flex-col justify-between animate-pulse">
        <div className="flex justify-between items-center">
          <div className="space-y-2">
            <div className="h-4 w-44 bg-zinc-800 rounded" />
            <div className="h-3 w-64 bg-zinc-800/70 rounded" />
          </div>
          <div className="h-6 w-28 bg-zinc-800 rounded" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-2 border-y border-white/[0.06]">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-1.5">
              <div className="h-2.5 w-16 bg-zinc-800 rounded" />
              <div className="h-4 w-12 bg-zinc-800/80 rounded" />
            </div>
          ))}
        </div>
        <div className="h-[240px] w-full bg-zinc-800/30 rounded" />
        <div className="h-3 w-56 bg-zinc-800/50 rounded mx-auto" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="h-[420px] flex flex-col items-center justify-center text-center p-6 space-y-3">
        <div className="w-10 h-10 rounded-lg bg-[#1d1f24] border border-white/[0.08] flex items-center justify-center text-amber-400">
          <AlertTriangle className="w-5 h-5" strokeWidth={1.5} />
        </div>
        <div className="space-y-1.5 max-w-md">
          <h3 className="text-sm font-medium text-[#f4f4f5]">
            Forecast Unavailable
          </h3>
          <p className="text-xs text-[#8e8e98] leading-relaxed">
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
  let trajectoryColor = 'text-[#b4b4bc]';
  if (predRange < 3) {
    trajectoryText = 'Stable';
    trajectoryColor = 'text-[#2dd4bf]';
  } else if (lastPred > firstPred) {
    trajectoryText = 'Rising';
    trajectoryColor = 'text-rose-400';
  } else if (lastPred < firstPred) {
    trajectoryText = 'Improving';
    trajectoryColor = 'text-[#4cc38a]';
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
  const safeDy = roundedMax >= 150 ? 6 : 0;
  const cautionDy = roundedMax >= 150 ? -6 : 0;

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const point = payload[0].payload;
      return (
        <div className="bg-[#191b1f] border border-white/[0.1] p-3 rounded-lg shadow-[0_12px_32px_rgba(0,0,0,0.6)] text-xs space-y-2 min-w-[180px]">
          <p className="text-[#b4b4bc] font-mono border-b border-white/[0.08] pb-1.5">
            {point.display_date} · {point.display_time}
          </p>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#8e8e98]">Expected PM2.5</span>
            <span className="font-medium text-[#2dd4bf] font-mono tabular-nums">
              {point.predicted_pm25} µg/m³
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#8e8e98]">{isConformal ? '90% Interval' : 'Estimate range'}</span>
            <span className="text-[#f4f4f5] font-mono tabular-nums">
              {point.lower_bound}–{point.upper_bound}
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
            24-Hour PM2.5 Forecast
          </h2>
          <p className="text-xs text-[#8e8e98] mt-1">
            {data.data_source === 'live_open_meteo'
              ? 'Open-Meteo CAMS numerical horizon'
              : `Conformal XGBoost · ${days_trained}d (${training_samples} samples)`}
          </p>
        </div>

        <span className="inline-flex items-center gap-2 text-xs font-medium px-3 py-1 rounded-lg bg-[#0e0f11] text-[#b4b4bc] border border-white/[0.08] self-start sm:self-auto whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-[#2dd4bf]" />
          {data.data_source === 'live_open_meteo' ? 'Numerical CAMS' : 'Conformal XGBoost'}
        </span>
      </div>

      {/* Inline KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-4 gap-y-3 border-y border-white/[0.08] py-3 xl:divide-x xl:divide-white/[0.08]">
        <div className="xl:pr-2">
          <span className="text-xs text-[#8e8e98] block">Current</span>
          <span className="text-sm font-medium text-[#f4f4f5] font-mono tabular-nums mt-0.5 block">
            {current_pm25} <span className="text-xs text-[#8e8e98] font-normal">µg/m³</span>
          </span>
        </div>
        <div className="xl:px-2">
          <span className="text-xs text-[#8e8e98] block">24h mean</span>
          <span className="text-sm font-medium text-[#2dd4bf] font-mono tabular-nums mt-0.5 block">
            {forecast_average} <span className="text-xs text-[#8e8e98] font-normal">µg/m³</span>
          </span>
        </div>
        <div className="xl:px-2">
          <span className="text-xs text-[#8e8e98] block">90% range</span>
          <span className="text-sm font-medium text-[#f4f4f5] font-mono tabular-nums mt-0.5 block">
            {p10Min}–{p90Max}
          </span>
        </div>
        <div className="xl:pl-2">
          <span className="text-xs text-[#8e8e98] block">Trajectory</span>
          <span className={`text-sm font-medium font-mono tabular-nums whitespace-nowrap mt-0.5 block ${trajectoryColor}`}>
            {trajectoryText} ({lastPred - firstPred >= 0 ? '+' : ''}{(lastPred - firstPred).toFixed(1)})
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
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
            <XAxis
              dataKey="display_time"
              stroke="#52525b"
              tick={{ fontSize: 11, fill: '#8e8e98' }}
              tickLine={false}
              tickFormatter={formatAxisTick}
              interval="preserveStartEnd"
              minTickGap={isMobile ? 42 : 36}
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
            <ReferenceLine
              x="Now"
              stroke="#8e8e98"
              strokeWidth={1}
              strokeDasharray="3 3"
              label={{ value: 'Now', fill: '#b4b4bc', fontSize: 11, position: 'insideTopLeft' }}
            />

            {/* Calm Teal Confidence Envelope */}
            <Area
              type="monotone"
              dataKey="confidence_range"
              fill="#2dd4bf"
              fillOpacity={0.09}
              stroke="none"
            />
            <Line
              type="monotone"
              dataKey="upper_bound"
              stroke="#2dd4bf"
              strokeWidth={1}
              strokeOpacity={0.35}
              strokeDasharray="3 3"
              dot={false}
              activeDot={false}
            />
            <Line
              type="monotone"
              dataKey="lower_bound"
              stroke="#2dd4bf"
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
              dot={{ r: 3, fill: '#2dd4bf', stroke: '#0e0f11', strokeWidth: 1.5 }}
              activeDot={{ r: 5, fill: '#2dd4bf', stroke: '#ffffff', strokeWidth: 2 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Clean Legend */}
      <div className="flex items-center justify-center gap-5 text-xs text-[#8e8e98] pt-1 flex-wrap">
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-0.5 bg-[#2dd4bf] rounded" />
          Predicted PM2.5
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-2 rounded-sm bg-[#2dd4bf]/20 border border-[#2dd4bf]/40" />
          {isConformal ? '90% Conformal Band' : 'Estimate Range'}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-2.5 h-0.5 bg-[#4cc38a]" />
          WHO Safe (15)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-2.5 h-0.5 bg-amber-500" />
          EPA Caution (35.5)
        </span>
      </div>
    </div>
  );
};
