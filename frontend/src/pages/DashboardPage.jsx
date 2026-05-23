import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Cpu, MemoryStick, HardDrive, Wifi, AlertTriangle,
  Server, TrendingUp, Activity, ChevronRight, Zap,
} from 'lucide-react';
import {
  PageHeader, MetricGauge, StatCard, StatusBadge,
  SeverityBadge, LoadingSpinner, EmptyState, HealthScoreRing,
} from '../components/ui';
import { MetricChart, ForecastChart, NetworkChart } from '../components/charts';
import { machinesAPI, metricsAPI, alertsAPI, predictionsAPI } from '../services/api';
import { getSocket, subscribeToMachine } from '../services/socket';
import { formatDistanceToNow } from 'date-fns';

// ─── Machine Quick Card ───────────────────────────────────────────────────────

function MachineQuickCard({ machine, onClick }) {
  const [liveMetric, setLiveMetric] = useState(null);

  useEffect(() => {
    const socket = getSocket();
    subscribeToMachine(machine.machineId);
    const handler = ({ machineId, metric }) => {
      if (machineId === machine.machineId) setLiveMetric(metric);
    };
    socket.on('metric:update', handler);
    return () => socket.off('metric:update', handler);
  }, [machine.machineId]);

  const cpu = liveMetric?.cpu ?? null;
  const ram = liveMetric?.ram ?? null;

  return (
    <div
      onClick={onClick}
      className="card cursor-pointer p-4 transition-all hover:translate-y-[-1px]"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-500/10">
            <Server className="h-4 w-4 text-accent-400" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white leading-tight">{machine.machineName}</p>
            <p className="text-xs text-slate-500">{machine.ip || machine.os || 'Unknown'}</p>
          </div>
        </div>
        <StatusBadge status={machine.status} />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'CPU', value: cpu, color: '#6366f1' },
          { label: 'RAM', value: ram, color: '#14b8a6' },
          { label: 'DISK', value: null, color: '#fbbf24' },
        ].map(({ label, value, color }) => (
          <div key={label} className="text-center">
            <MetricGauge value={value ?? 0} color={color} size={60} showPercent />
            <p className="mt-0.5 text-[9px] uppercase tracking-wider text-slate-500">{label}</p>
          </div>
        ))}
      </div>

      {machine.lastSeen && (
        <p className="mt-2 text-[10px] text-slate-600">
          Last seen {formatDistanceToNow(new Date(machine.lastSeen), { addSuffix: true })}
        </p>
      )}
    </div>
  );
}

// ─── Live Metric Panel ────────────────────────────────────────────────────────

function LiveMetricPanel({ machineId }) {
  const [liveMetric, setLiveMetric] = useState(null);
  const [history, setHistory] = useState([]);

  const { data: historyData } = useQuery({
    queryKey: ['metrics-history', machineId, '1h'],
    queryFn: () => metricsAPI.history(machineId, '1h', 200).then((r) => r.data.metrics),
    enabled: !!machineId,
  });

  const { data: prediction } = useQuery({
    queryKey: ['prediction', machineId],
    queryFn: () => predictionsAPI.latest(machineId).then((r) => r.data.prediction),
    enabled: !!machineId,
    refetchInterval: 60000,
  });

  useEffect(() => {
    if (historyData) setHistory(historyData);
  }, [historyData]);

  useEffect(() => {
    if (!machineId) return;
    const socket = getSocket();
    subscribeToMachine(machineId);
    const handler = ({ machineId: mid, metric }) => {
      if (mid === machineId) {
        setLiveMetric(metric);
        setHistory((prev) => {
          const next = [...prev, { ...metric, timestamp: metric.timestamp || new Date() }];
          return next.slice(-300);
        });
      }
    };
    socket.on('metric:update', handler);
    return () => socket.off('metric:update', handler);
  }, [machineId]);

  const cpu = liveMetric?.cpu ?? history.at(-1)?.cpu ?? 0;
  const ram = liveMetric?.ram ?? history.at(-1)?.ram ?? 0;
  const disk = liveMetric?.disk ?? history.at(-1)?.disk ?? 0;
  const netIn = liveMetric?.netIn ?? 0;
  const netOut = liveMetric?.netOut ?? 0;

  return (
    <div className="space-y-4">
      {/* Gauges row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'CPU', value: cpu, color: '#6366f1', icon: Cpu },
          { label: 'Memory', value: ram, color: '#14b8a6', icon: MemoryStick },
          { label: 'Disk', value: disk, color: '#fbbf24', icon: HardDrive },
          { label: 'Net In', value: (netIn / 1024).toFixed(0), unit: 'KB/s', color: '#34d399', icon: Wifi, raw: true },
        ].map(({ label, value, color, icon: Icon, unit, raw }) => (
          <div key={label} className="card p-4 flex flex-col items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: `${color}15` }}>
              <Icon className="h-4 w-4" style={{ color }} />
            </div>
            {raw ? (
              <div className="text-center">
                <p className="font-display text-2xl font-bold text-white">{value}</p>
                <p className="text-xs text-slate-500">{unit}</p>
              </div>
            ) : (
              <MetricGauge value={value} color={color} size={80} />
            )}
            <p className="text-xs text-slate-400">{label}</p>
          </div>
        ))}
      </div>

      {/* CPU/RAM chart */}
      <div className="card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-300">CPU & RAM — Last Hour</h3>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-accent-500" />CPU</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-teal-500" />RAM</span>
          </div>
        </div>
        <MetricChart
          data={history}
          series={[
            { key: 'cpu', label: 'CPU' },
            { key: 'ram', label: 'RAM' },
          ]}
          height={200}
        />
      </div>

      {/* Forecast */}
      {prediction && (
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-300">AI Forecast — CPU</h3>
            <div className="flex items-center gap-2">
              <span className="badge badge-low text-[10px]">
                {(prediction.confidence * 100).toFixed(0)}% confidence
              </span>
            </div>
          </div>
          <ForecastChart
            history={history}
            forecastPoints={prediction.forecastPoints || []}
            metric="cpu"
            height={180}
          />
        </div>
      )}

      {/* Network chart */}
      <div className="card p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-300">Network Traffic</h3>
        <NetworkChart data={history} height={160} />
      </div>
    </div>
  );
}

// ─── Dashboard Page ───────────────────────────────────────────────────────────

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const [selectedMachineId, setSelectedMachineId] = useState(null);

  const { data: machinesData, isLoading: machinesLoading } = useQuery({
    queryKey: ['machines'],
    queryFn: () => machinesAPI.list().then((r) => r.data),
    refetchInterval: 30000,
  });

  const { data: alertSummary } = useQuery({
    queryKey: ['alert-summary'],
    queryFn: () => alertsAPI.summary().then((r) => r.data.summary),
    refetchInterval: 15000,
  });

  const { data: recentAlerts } = useQuery({
    queryKey: ['alerts-recent'],
    queryFn: () => alertsAPI.list({ resolved: 'false', limit: 5 }).then((r) => r.data.alerts),
    refetchInterval: 20000,
  });

  const machines = machinesData?.machines || [];
  const onlineMachines = machines.filter((m) => m.status === 'online' || m.status === 'warning' || m.status === 'critical');

  // Auto-select first machine
  useEffect(() => {
    if (!selectedMachineId && machines.length > 0) {
      setSelectedMachineId(machines[0].machineId);
    }
  }, [machines]);

  // Listen for global metric updates to refresh machine cards
  useEffect(() => {
    const socket = getSocket();
    const handler = () => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
    };
    socket.on('machine:status', handler);
    return () => socket.off('machine:status', handler);
  }, [queryClient]);

  if (machinesLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Real-time system overview"
        actions={
          <Link to="/machines" className="btn-ghost text-xs">
            All Machines <ChevronRight className="h-3 w-3" />
          </Link>
        }
      />

      {/* Summary stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard title="Total Machines" value={machines.length} icon={Server} color="accent" />
        <StatCard title="Online" value={onlineMachines.length} icon={Activity} color="emerald" />
        <StatCard title="Active Alerts" value={alertSummary?.total ?? 0} icon={AlertTriangle} color="amber" />
        <StatCard title="Critical" value={alertSummary?.critical ?? 0} icon={Zap} color="rose" />
      </div>

      {machines.length === 0 ? (
        <EmptyState
          icon={Server}
          title="No machines registered"
          description="Deploy the SysMon agent on a machine to start monitoring. See docs/SETUP.md for instructions."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          {/* Left: machine list + alerts */}
          <div className="space-y-4 xl:col-span-1">
            {/* Machine cards */}
            <div>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Machines ({machines.length})
              </h2>
              <div className="space-y-3">
                {machines.slice(0, 6).map((m) => (
                  <MachineQuickCard
                    key={m.machineId}
                    machine={m}
                    onClick={() => setSelectedMachineId(m.machineId)}
                  />
                ))}
              </div>
            </div>

            {/* Recent alerts */}
            {recentAlerts && recentAlerts.length > 0 && (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Recent Alerts
                  </h2>
                  <Link to="/alerts" className="text-xs text-accent-400 hover:text-accent-300">
                    View all
                  </Link>
                </div>
                <div className="space-y-2">
                  {recentAlerts.map((alert) => (
                    <div key={alert._id} className="card px-3 py-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-slate-300">{alert.machineName}</p>
                          <p className="mt-0.5 text-xs text-slate-500 line-clamp-1">{alert.message}</p>
                        </div>
                        <SeverityBadge severity={alert.severity} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: live metrics for selected machine */}
          <div className="xl:col-span-2">
            {selectedMachineId && (
              <>
                <div className="mb-3 flex items-center gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Live Metrics
                  </h2>
                  <span className="text-xs text-slate-600">—</span>
                  <span className="text-xs text-slate-400">
                    {machines.find((m) => m.machineId === selectedMachineId)?.machineName}
                  </span>
                </div>
                <LiveMetricPanel machineId={selectedMachineId} />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
