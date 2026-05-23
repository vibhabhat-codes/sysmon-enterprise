import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft, Cpu, MemoryStick, HardDrive, Wifi,
  Brain, AlertTriangle, Activity, Shield, TrendingUp,
} from 'lucide-react';
import {
  PageHeader, MetricGauge, StatusBadge, SeverityBadge,
  LoadingSpinner, HealthScoreRing,
} from '../components/ui';
import { MetricChart, ForecastChart, NetworkChart } from '../components/charts';
import { machinesAPI, metricsAPI, predictionsAPI, alertsAPI } from '../services/api';
import { getSocket, subscribeToMachine } from '../services/socket';
import { formatDistanceToNow, format } from 'date-fns';
import clsx from 'clsx';

export default function MachineDetailPage() {
  const { machineId } = useParams();
  const [liveMetric, setLiveMetric] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyRange, setHistoryRange] = useState('1h');

  const { data: machineData } = useQuery({
    queryKey: ['machine', machineId],
    queryFn: () => machinesAPI.get(machineId).then((r) => r.data),
    refetchInterval: 30000,
  });

  const { data: historyData, refetch: refetchHistory } = useQuery({
    queryKey: ['metrics-history', machineId, historyRange],
    queryFn: () => metricsAPI.history(machineId, historyRange, 500).then((r) => r.data.metrics),
    enabled: !!machineId,
  });

  const { data: prediction } = useQuery({
    queryKey: ['prediction', machineId],
    queryFn: () => predictionsAPI.latest(machineId).then((r) => r.data.prediction),
    enabled: !!machineId,
    refetchInterval: 60000,
  });

  const { data: alertsData } = useQuery({
    queryKey: ['alerts', machineId],
    queryFn: () => alertsAPI.list({ machineId, resolved: 'false', limit: 10 }).then((r) => r.data.alerts),
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (historyData) setHistory(historyData);
  }, [historyData]);

  useEffect(() => {
    if (!machineId) return;
    subscribeToMachine(machineId);
    const socket = getSocket();
    const handler = ({ machineId: mid, metric }) => {
      if (mid === machineId) {
        setLiveMetric(metric);
        setHistory((prev) => [...prev, { ...metric, timestamp: metric.timestamp || new Date() }].slice(-500));
      }
    };
    socket.on('metric:update', handler);
    return () => socket.off('metric:update', handler);
  }, [machineId]);

  const machine = machineData?.machine;
  const cpu = liveMetric?.cpu ?? history.at(-1)?.cpu ?? 0;
  const ram = liveMetric?.ram ?? history.at(-1)?.ram ?? 0;
  const disk = liveMetric?.disk ?? history.at(-1)?.disk ?? 0;
  const netIn = liveMetric?.netIn ?? 0;
  const netOut = liveMetric?.netOut ?? 0;

  if (!machine) {
    return <div className="flex h-64 items-center justify-center"><LoadingSpinner size="lg" /></div>;
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link to="/machines" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-200">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-xl font-bold text-white">{machine.machineName}</h1>
            <StatusBadge status={machine.status} />
          </div>
          <p className="text-xs text-slate-500">
            {machine.ip} · {machine.os} · {machine.cpuCores} cores · {machine.totalRam}GB RAM
          </p>
        </div>
        {prediction && (
          <HealthScoreRing score={prediction.healthScore ?? 0} size={72} />
        )}
      </div>

      {/* Live gauges */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'CPU', value: cpu, color: '#6366f1', icon: Cpu },
          { label: 'Memory', value: ram, color: '#14b8a6', icon: MemoryStick },
          { label: 'Disk', value: disk, color: '#fbbf24', icon: HardDrive },
          { label: 'Processes', value: liveMetric?.processCount ?? '—', raw: true, icon: Activity, color: '#818cf8' },
        ].map(({ label, value, color, icon: Icon, raw }) => (
          <div key={label} className="card flex flex-col items-center gap-2 p-4">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: `${color}18` }}>
              <Icon className="h-4 w-4" style={{ color }} />
            </div>
            {raw ? (
              <p className="font-display text-3xl font-bold text-white">{value}</p>
            ) : (
              <MetricGauge value={value} color={color} size={90} />
            )}
            <p className="text-xs text-slate-400">{label}</p>
          </div>
        ))}
      </div>

      {/* AI Insight cards */}
      {prediction && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              label: 'Predicted CPU',
              value: `${prediction.predictedCpu?.toFixed(1)}%`,
              icon: TrendingUp,
              color: 'accent',
              subtitle: 'Next ~5 min',
            },
            {
              label: 'Predicted RAM',
              value: `${prediction.predictedRam?.toFixed(1)}%`,
              icon: Brain,
              color: 'teal',
              subtitle: 'Next ~5 min',
            },
            {
              label: 'Crash Probability',
              value: `${((prediction.crashProbability || 0) * 100).toFixed(0)}%`,
              icon: Shield,
              color: prediction.crashProbability > 0.5 ? 'rose' : 'emerald',
              subtitle: 'Next 10 min',
            },
            {
              label: 'Risk Score',
              value: `${prediction.riskScore?.toFixed(0) ?? '—'}/100`,
              icon: AlertTriangle,
              color: prediction.riskScore > 60 ? 'amber' : 'emerald',
              subtitle: prediction.isAnomaly ? '⚠ Anomaly detected' : 'Normal',
            },
          ].map(({ label, value, icon: Icon, color, subtitle }) => {
            const colorMap = {
              accent: 'text-accent-400 bg-accent-500/10',
              teal: 'text-teal-400 bg-teal-500/10',
              rose: 'text-rose-400 bg-rose-500/10',
              amber: 'text-amber-400 bg-amber-500/10',
              emerald: 'text-emerald-400 bg-emerald-500/10',
            };
            return (
              <div key={label} className="card p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs text-slate-500">{label}</p>
                  <div className={clsx('rounded-md p-1.5', colorMap[color])}>
                    <Icon className={clsx('h-3.5 w-3.5', colorMap[color].split(' ')[0])} />
                  </div>
                </div>
                <p className="font-display text-2xl font-bold text-white">{value}</p>
                <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Charts section */}
      <div className="grid gap-4 xl:grid-cols-2">
        {/* CPU/RAM history */}
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">CPU & RAM History</h3>
            <div className="flex items-center gap-1">
              {['1h', '6h', '24h'].map((r) => (
                <button
                  key={r}
                  onClick={() => setHistoryRange(r)}
                  className={clsx(
                    'rounded px-2 py-0.5 text-xs',
                    historyRange === r ? 'bg-accent-500/20 text-accent-400' : 'text-slate-500 hover:text-slate-300'
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <MetricChart
            data={history}
            series={[{ key: 'cpu', label: 'CPU' }, { key: 'ram', label: 'RAM' }]}
            height={200}
          />
        </div>

        {/* Disk & Network */}
        <div className="card p-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-200">Network Traffic</h3>
          <NetworkChart data={history} height={200} />
        </div>
      </div>

      {/* Forecast chart */}
      {prediction?.forecastPoints?.length > 0 && (
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">AI Forecast</h3>
            <span className="text-xs text-slate-500">
              Confidence: {((prediction.confidence || 0) * 100).toFixed(0)}%
            </span>
          </div>
          <ForecastChart history={history} forecastPoints={prediction.forecastPoints} metric="cpu" height={200} />
        </div>
      )}

      {/* Active alerts */}
      {alertsData?.length > 0 && (
        <div className="card p-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-200">Active Alerts</h3>
          <div className="space-y-2">
            {alertsData.map((alert) => (
              <div key={alert._id} className="flex items-start gap-3 rounded-lg px-3 py-2.5"
                style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)' }}>
                <SeverityBadge severity={alert.severity} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-slate-300">{alert.message}</p>
                  <p className="mt-0.5 text-[10px] text-slate-600">
                    {format(new Date(alert.createdAt), 'MMM d, HH:mm')}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Machine info */}
      <div className="card p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-200">System Information</h3>
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
          {[
            ['Machine ID', machine.machineId],
            ['Hostname', machine.hostname || '—'],
            ['IP Address', machine.ip || '—'],
            ['OS', machine.os || '—'],
            ['OS Version', machine.osVersion || '—'],
            ['CPU Cores', machine.cpuCores || '—'],
            ['Total RAM', machine.totalRam ? `${machine.totalRam} GB` : '—'],
            ['Total Disk', machine.totalDisk ? `${machine.totalDisk} GB` : '—'],
            ['Agent Version', machine.agentVersion || '—'],
            ['Last Seen', machine.lastSeen ? formatDistanceToNow(new Date(machine.lastSeen), { addSuffix: true }) : '—'],
          ].map(([k, v]) => (
            <div key={k}>
              <p className="text-[10px] text-slate-500 uppercase tracking-wide">{k}</p>
              <p className="text-xs font-medium text-slate-300 font-mono mt-0.5">{v}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
