import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Server, Calendar } from 'lucide-react';
import { PageHeader, LoadingSpinner, EmptyState } from '../components/ui';
import { MetricChart, NetworkChart, UsageHeatmap } from '../components/charts';
import { machinesAPI, metricsAPI } from '../services/api';
import clsx from 'clsx';

export default function AnalyticsPage() {
  const [selectedMachineId, setSelectedMachineId] = useState(null);
  const [historyRange, setHistoryRange] = useState('24h');
  const [heatmapMetric, setHeatmapMetric] = useState('avgCpu');

  const { data: machinesData } = useQuery({
    queryKey: ['machines'],
    queryFn: () => machinesAPI.list().then((r) => r.data),
    onSuccess: (d) => {
      if (!selectedMachineId && d.machines?.length > 0) {
        setSelectedMachineId(d.machines[0].machineId);
      }
    },
  });

  const machines = machinesData?.machines || [];

  // Set default on first load
  React.useEffect(() => {
    if (!selectedMachineId && machines.length > 0) {
      setSelectedMachineId(machines[0].machineId);
    }
  }, [machines]);

  const { data: historyData, isLoading: histLoading } = useQuery({
    queryKey: ['metrics-history', selectedMachineId, historyRange],
    queryFn: () => metricsAPI.history(selectedMachineId, historyRange, 1000).then((r) => r.data.metrics),
    enabled: !!selectedMachineId,
  });

  const { data: heatmapData, isLoading: heatLoading } = useQuery({
    queryKey: ['heatmap', selectedMachineId],
    queryFn: () => metricsAPI.heatmap(selectedMachineId).then((r) => r.data.heatmap),
    enabled: !!selectedMachineId,
  });

  const metrics = historyData || [];
  const heatmap = heatmapData || [];

  // Compute summary stats
  const avgCpu = metrics.length ? (metrics.reduce((s, m) => s + m.cpu, 0) / metrics.length).toFixed(1) : '—';
  const maxCpu = metrics.length ? Math.max(...metrics.map((m) => m.cpu)).toFixed(1) : '—';
  const avgRam = metrics.length ? (metrics.reduce((s, m) => s + m.ram, 0) / metrics.length).toFixed(1) : '—';
  const maxRam = metrics.length ? Math.max(...metrics.map((m) => m.ram)).toFixed(1) : '—';

  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" subtitle="Historical trends and usage patterns" />

      {machines.length === 0 ? (
        <EmptyState icon={BarChart3} title="No data yet" description="Start monitoring machines to see analytics." />
      ) : (
        <>
          {/* Controls */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {/* Machine selector */}
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-slate-500 flex-shrink-0" />
              <select
                value={selectedMachineId || ''}
                onChange={(e) => setSelectedMachineId(e.target.value)}
                className="rounded-lg border bg-white/5 px-3 py-1.5 text-sm text-white outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {machines.map((m) => (
                  <option key={m.machineId} value={m.machineId} style={{ background: '#0d1a35' }}>
                    {m.machineName}
                  </option>
                ))}
              </select>
            </div>

            {/* Range */}
            <div className="flex items-center gap-1 rounded-lg border p-1" style={{ borderColor: 'var(--border-subtle)' }}>
              {['1h', '6h', '24h', '7d'].map((r) => (
                <button
                  key={r}
                  onClick={() => setHistoryRange(r)}
                  className={clsx(
                    'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                    historyRange === r ? 'bg-accent-500/20 text-accent-400' : 'text-slate-500 hover:text-slate-300'
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Summary stats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Avg CPU', value: `${avgCpu}%`, color: 'text-accent-400' },
              { label: 'Peak CPU', value: `${maxCpu}%`, color: 'text-rose-400' },
              { label: 'Avg RAM', value: `${avgRam}%`, color: 'text-teal-400' },
              { label: 'Peak RAM', value: `${maxRam}%`, color: 'text-amber-400' },
            ].map(({ label, value, color }) => (
              <div key={label} className="card p-4">
                <p className="text-xs text-slate-500">{label}</p>
                <p className={clsx('font-display text-2xl font-bold mt-1', color)}>{value}</p>
                <p className="text-xs text-slate-600 mt-0.5">{historyRange} window</p>
              </div>
            ))}
          </div>

          {histLoading ? (
            <div className="flex h-40 items-center justify-center"><LoadingSpinner /></div>
          ) : metrics.length === 0 ? (
            <EmptyState icon={BarChart3} title="No historical data" description="Data will appear as the agent sends metrics." />
          ) : (
            <>
              {/* CPU/RAM trend */}
              <div className="card p-4">
                <h3 className="mb-3 text-sm font-semibold text-slate-200">CPU & RAM Trend</h3>
                <MetricChart
                  data={metrics}
                  series={[
                    { key: 'cpu', label: 'CPU' },
                    { key: 'ram', label: 'RAM' },
                    { key: 'disk', label: 'Disk' },
                  ]}
                  height={240}
                />
              </div>

              {/* Network trend */}
              <div className="card p-4">
                <h3 className="mb-3 text-sm font-semibold text-slate-200">Network I/O</h3>
                <NetworkChart data={metrics} height={200} />
              </div>

              {/* Heatmap */}
              <div className="card p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-200">Usage Heatmap — Last 7 Days</h3>
                  <div className="flex items-center gap-1">
                    {['avgCpu', 'avgRam'].map((m) => (
                      <button
                        key={m}
                        onClick={() => setHeatmapMetric(m)}
                        className={clsx(
                          'rounded px-2.5 py-1 text-xs',
                          heatmapMetric === m ? 'bg-accent-500/20 text-accent-400' : 'text-slate-500'
                        )}
                      >
                        {m === 'avgCpu' ? 'CPU' : 'RAM'}
                      </button>
                    ))}
                  </div>
                </div>
                {heatLoading ? (
                  <div className="flex h-20 items-center justify-center"><LoadingSpinner /></div>
                ) : heatmap.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">Need 7 days of data for heatmap</p>
                ) : (
                  <UsageHeatmap data={heatmap} metric={heatmapMetric} />
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
