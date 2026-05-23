import React from 'react';
import clsx from 'clsx';

// ─── MetricGauge ─────────────────────────────────────────────────────────────
// SVG radial gauge for CPU/RAM/Disk

export function MetricGauge({ value = 0, label, color = '#6366f1', size = 120, showPercent = true }) {
  const radius = (size - 20) / 2;
  const circumference = radius * Math.PI * 1.5; // 270° arc
  const offset = circumference - (value / 100) * circumference;
  const center = size / 2;

  // Color based on value if not provided
  const dynamicColor = value >= 90 ? '#f43f5e' : value >= 70 ? '#fbbf24' : color;

  return (
    <div className="relative inline-flex flex-col items-center">
      <svg width={size} height={size * 0.85} viewBox={`0 0 ${size} ${size * 0.85}`}>
        {/* Track */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${radius * 2 * Math.PI}`}
          strokeDashoffset={0}
          transform={`rotate(135 ${center} ${center})`}
        />
        {/* Fill */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={dynamicColor}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${radius * 2 * Math.PI}`}
          strokeDashoffset={offset}
          transform={`rotate(135 ${center} ${center})`}
          style={{ transition: 'stroke-dashoffset 0.6s ease, stroke 0.3s ease' }}
          filter={`drop-shadow(0 0 6px ${dynamicColor}60)`}
        />
        {/* Value text */}
        {showPercent && (
          <text
            x={center}
            y={center + 4}
            textAnchor="middle"
            fill="white"
            fontSize={size * 0.18}
            fontWeight="700"
            fontFamily="'Space Grotesk', sans-serif"
          >
            {Math.round(value)}%
          </text>
        )}
      </svg>
      {label && (
        <p className="mt-0.5 text-center text-xs font-medium text-slate-400">{label}</p>
      )}
    </div>
  );
}

// ─── StatCard ─────────────────────────────────────────────────────────────────

export function StatCard({ title, value, unit, icon: Icon, color = 'accent', trend, subtitle, glow }) {
  const colorMap = {
    accent: 'text-accent-400 bg-accent-500/10',
    teal: 'text-teal-400 bg-teal-500/10',
    amber: 'text-amber-400 bg-amber-500/10',
    rose: 'text-rose-400 bg-rose-500/10',
    emerald: 'text-emerald-400 bg-emerald-500/10',
  };

  return (
    <div className={clsx('card p-5', glow && `card-glow-${glow}`)}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</p>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="metric-value text-white">{value ?? '—'}</span>
            {unit && <span className="text-sm text-slate-400">{unit}</span>}
          </div>
          {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={clsx('rounded-lg p-2.5', colorMap[color])}>
            <Icon className={clsx('h-5 w-5', colorMap[color].split(' ')[0])} />
          </div>
        )}
      </div>
      {trend !== undefined && (
        <div className="mt-3 flex items-center gap-1">
          <span className={clsx('text-xs font-medium', trend >= 0 ? 'text-rose-400' : 'text-emerald-400')}>
            {trend >= 0 ? '↑' : '↓'} {Math.abs(trend).toFixed(1)}%
          </span>
          <span className="text-xs text-slate-500">vs last reading</span>
        </div>
      )}
    </div>
  );
}

// ─── StatusBadge ─────────────────────────────────────────────────────────────

export function StatusBadge({ status }) {
  return (
    <span className={clsx('badge', `badge-${status}`)}>
      <span className={clsx(
        'h-1.5 w-1.5 rounded-full',
        status === 'online' ? 'bg-emerald-400' :
        status === 'warning' ? 'bg-amber-400' :
        status === 'critical' ? 'bg-rose-400' :
        'bg-slate-400'
      )} />
      {status}
    </span>
  );
}

// ─── SeverityBadge ───────────────────────────────────────────────────────────

export function SeverityBadge({ severity }) {
  return (
    <span className={clsx('badge', `badge-${severity}`)}>
      {severity}
    </span>
  );
}

// ─── LoadingSpinner ───────────────────────────────────────────────────────────

export function LoadingSpinner({ size = 'md', className }) {
  const sizes = { sm: 'h-4 w-4', md: 'h-6 w-6', lg: 'h-10 w-10' };
  return (
    <div className={clsx('animate-spin rounded-full border-2 border-accent-500/20 border-t-accent-500', sizes[size], className)} />
  );
}

// ─── EmptyState ───────────────────────────────────────────────────────────────

export function EmptyState({ icon: Icon, title, description }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {Icon && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-500/10 ring-1 ring-accent-500/20">
          <Icon className="h-7 w-7 text-accent-400/60" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-slate-300">{title}</h3>
      {description && <p className="mt-1 text-xs text-slate-500 max-w-xs">{description}</p>}
    </div>
  );
}

// ─── PageHeader ───────────────────────────────────────────────────────────────

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex items-start justify-between">
      <div>
        <h1 className="font-display text-xl font-bold text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

// ─── HealthScoreRing ──────────────────────────────────────────────────────────

export function HealthScoreRing({ score = 0, size = 100 }) {
  const r = (size - 12) / 2;
  const circumference = 2 * Math.PI * r;
  const fill = (score / 100) * circumference;
  const offset = circumference - fill;

  const color = score >= 80 ? '#34d399' : score >= 60 ? '#fbbf24' : '#f43f5e';

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="6" />
        <circle
          cx={size / 2} cy={size / 2} r={r}
          fill="none" stroke={color} strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 0.8s ease, stroke 0.3s ease' }}
          filter={`drop-shadow(0 0 5px ${color}80)`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-xl font-bold text-white">{Math.round(score)}</span>
        <span className="text-[9px] uppercase tracking-wider text-slate-500">health</span>
      </div>
    </div>
  );
}
