import React from 'react';
import {
  AreaChart, Area, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ReferenceLine, Legend,
} from 'recharts';
import { format } from 'date-fns';

const COLORS = {
  cpu: '#6366f1',
  ram: '#14b8a6',
  disk: '#fbbf24',
  netIn: '#34d399',
  netOut: '#fb7185',
  predicted: '#818cf8',
};

const tooltipStyle = {
  backgroundColor: 'rgba(6,13,31,0.95)',
  border: '1px solid rgba(99,102,241,0.2)',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#e2e8f0',
};

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={tooltipStyle} className="px-3 py-2">
      <p className="mb-1 text-xs text-slate-500">
        {label ? format(new Date(label), 'HH:mm:ss') : ''}
      </p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-slate-300 capitalize">{p.name}:</span>
          <span className="font-mono font-medium text-white">
            {typeof p.value === 'number' ? p.value.toFixed(1) : p.value}
            {p.unit || '%'}
          </span>
        </div>
      ))}
    </div>
  );
};

// ─── MetricChart - Multi-series area chart ────────────────────────────────────

export function MetricChart({ data = [], series = [], height = 220, showGrid = true }) {
  const chartData = data.map((d) => ({
    ...d,
    ts: new Date(d.timestamp).getTime(),
  }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={chartData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={COLORS[s.key] || s.color} stopOpacity={0.25} />
              <stop offset="95%" stopColor={COLORS[s.key] || s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        {showGrid && (
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
        )}
        <XAxis
          dataKey="ts"
          tickFormatter={(v) => format(new Date(v), 'HH:mm')}
          tick={{ fontSize: 10, fill: '#64748b' }}
          axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
          tickLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          domain={[0, 100]}
          tick={{ fontSize: 10, fill: '#64748b' }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${v}%`}
        />
        <Tooltip content={<CustomTooltip />} />
        {series.map((s) => (
          <Area
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.label || s.key}
            stroke={COLORS[s.key] || s.color}
            strokeWidth={1.5}
            fill={`url(#grad-${s.key})`}
            dot={false}
            activeDot={{ r: 3, strokeWidth: 0 }}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ─── ForecastChart - Current + predicted overlay ──────────────────────────────

export function ForecastChart({ history = [], forecastPoints = [], metric = 'cpu', height = 200 }) {
  const historyData = history.slice(-30).map((d) => ({
    ts: new Date(d.timestamp).getTime(),
    actual: d[metric],
  }));

  // Append forecast data after history
  const lastTs = historyData.at(-1)?.ts || Date.now();
  const forecastData = forecastPoints.map((fp) => ({
    ts: lastTs + fp.minutesAhead * 60 * 1000,
    predicted: metric === 'cpu' ? fp.predictedCpu : fp.predictedRam,
  }));

  const combined = [
    ...historyData,
    { ts: lastTs, actual: historyData.at(-1)?.actual, predicted: historyData.at(-1)?.[metric] },
    ...forecastData,
  ];

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={combined} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
        <XAxis
          dataKey="ts"
          tickFormatter={(v) => format(new Date(v), 'HH:mm')}
          tick={{ fontSize: 10, fill: '#64748b' }}
          axisLine={false} tickLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          domain={[0, 100]}
          tick={{ fontSize: 10, fill: '#64748b' }}
          axisLine={false} tickLine={false}
          tickFormatter={(v) => `${v}%`}
        />
        <Tooltip content={<CustomTooltip />} />
        <ReferenceLine x={lastTs} stroke="rgba(255,255,255,0.15)" strokeDasharray="4 4" label={{ value: 'now', fill: '#64748b', fontSize: 10 }} />
        <Line type="monotone" dataKey="actual" name="Actual" stroke={COLORS.cpu} strokeWidth={1.5} dot={false} activeDot={{ r: 3 }} connectNulls />
        <Line type="monotone" dataKey="predicted" name="Predicted" stroke="#818cf8" strokeWidth={1.5} strokeDasharray="5 3" dot={false} activeDot={{ r: 3 }} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}

// ─── NetworkChart ─────────────────────────────────────────────────────────────

export function NetworkChart({ data = [], height = 180 }) {
  const chartData = data.map((d) => ({
    ts: new Date(d.timestamp).getTime(),
    netIn: d.netIn ? d.netIn / 1024 : 0,   // KB/s
    netOut: d.netOut ? d.netOut / 1024 : 0,
  }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={chartData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="grad-netIn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#34d399" stopOpacity={0.2} />
            <stop offset="95%" stopColor="#34d399" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="grad-netOut" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#fb7185" stopOpacity={0.2} />
            <stop offset="95%" stopColor="#fb7185" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
        <XAxis dataKey="ts" tickFormatter={(v) => format(new Date(v), 'HH:mm')} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
        <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v.toFixed(0)}K`} />
        <Tooltip content={<CustomTooltip />} />
        <Legend iconType="circle" iconSize={6} wrapperStyle={{ fontSize: 11, color: '#94a3b8' }} />
        <Area type="monotone" dataKey="netIn" name="Download" stroke="#34d399" strokeWidth={1.5} fill="url(#grad-netIn)" dot={false} unit="KB/s" />
        <Area type="monotone" dataKey="netOut" name="Upload" stroke="#fb7185" strokeWidth={1.5} fill="url(#grad-netOut)" dot={false} unit="KB/s" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ─── UsageHeatmap ─────────────────────────────────────────────────────────────

export function UsageHeatmap({ data = [], metric = 'avgCpu' }) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hours = Array.from({ length: 24 }, (_, i) => i);

  const getVal = (day, hour) => {
    const d = data.find((x) => x.day === day && x.hour === hour);
    return d?.[metric] ?? 0;
  };

  const getColor = (val) => {
    if (val === 0) return 'rgba(255,255,255,0.03)';
    if (val < 30) return 'rgba(52,211,153,0.3)';
    if (val < 60) return 'rgba(251,191,36,0.3)';
    if (val < 80) return 'rgba(249,115,22,0.4)';
    return 'rgba(244,63,94,0.5)';
  };

  return (
    <div className="overflow-x-auto">
      <div style={{ minWidth: 600 }}>
        {/* Hour labels */}
        <div className="mb-1 ml-10 flex gap-0.5">
          {hours.filter((_, i) => i % 3 === 0).map((h) => (
            <div key={h} className="w-8 text-center text-[9px] text-slate-600">{h}h</div>
          ))}
        </div>
        {/* Grid */}
        {days.map((day, dayIdx) => (
          <div key={day} className="flex items-center gap-0.5 mb-0.5">
            <span className="w-10 text-right text-[10px] text-slate-500 pr-2">{day}</span>
            {hours.map((hour) => {
              const val = getVal(dayIdx, hour);
              return (
                <div
                  key={hour}
                  className="h-5 flex-1 rounded-sm cursor-pointer transition-transform hover:scale-110"
                  style={{ background: getColor(val), minWidth: 14 }}
                  title={`${day} ${hour}:00 — ${val.toFixed(0)}%`}
                />
              );
            })}
          </div>
        ))}
        {/* Legend */}
        <div className="mt-3 flex items-center gap-3 text-[10px] text-slate-500">
          <span>Low</span>
          {['rgba(52,211,153,0.4)', 'rgba(251,191,36,0.4)', 'rgba(249,115,22,0.5)', 'rgba(244,63,94,0.6)'].map((c, i) => (
            <div key={i} className="h-3 w-6 rounded-sm" style={{ background: c }} />
          ))}
          <span>High</span>
        </div>
      </div>
    </div>
  );
}
