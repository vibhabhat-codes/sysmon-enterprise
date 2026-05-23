import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Server, ChevronRight, RefreshCw, Plus, Search,
  Cpu, MemoryStick, HardDrive, Wifi, Clock,
} from 'lucide-react';
import {
  PageHeader, StatusBadge, LoadingSpinner, EmptyState,
} from '../components/ui';
import { machinesAPI } from '../services/api';
import { formatDistanceToNow } from 'date-fns';
import clsx from 'clsx';

function UsageBar({ value, color }) {
  const bg =
    value >= 90 ? '#f43f5e' :
    value >= 70 ? '#fbbf24' :
    color;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/5">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${Math.min(value, 100)}%`, background: bg }}
        />
      </div>
      <span className="font-mono text-xs tabular-nums text-slate-300">
        {value != null ? `${value.toFixed(0)}%` : '—'}
      </span>
    </div>
  );
}

function RiskBadge({ value }) {
  const level = value >= 70 ? 'critical' : value >= 40 ? 'high' : value >= 20 ? 'medium' : 'low';
  const colorMap = {
    critical: 'text-rose-400 bg-rose-500/10',
    high: 'text-orange-400 bg-orange-500/10',
    medium: 'text-amber-400 bg-amber-500/10',
    low: 'text-emerald-400 bg-emerald-500/10',
  };
  return (
    <span className={clsx('rounded-md px-2 py-0.5 text-xs font-semibold', colorMap[level])}>
      {value != null ? `${value.toFixed(0)}%` : '—'}
    </span>
  );
}

export default function MachinesPage() {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('name');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['machines-compare'],
    queryFn: () => machinesAPI.compare().then((r) => r.data.comparisons),
    refetchInterval: 15000,
  });

  const { data: machinesData } = useQuery({
    queryKey: ['machines'],
    queryFn: () => machinesAPI.list().then((r) => r.data),
  });

  const comparisons = data || [];
  const machines = machinesData?.machines || [];

  const filtered = comparisons
    .filter((m) =>
      m.machineName?.toLowerCase().includes(search.toLowerCase()) ||
      m.machineId?.toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => {
      if (sortBy === 'cpu') return (b.cpu ?? 0) - (a.cpu ?? 0);
      if (sortBy === 'ram') return (b.ram ?? 0) - (a.ram ?? 0);
      if (sortBy === 'status') return a.status?.localeCompare(b.status);
      return a.machineName?.localeCompare(b.machineName);
    });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Machines"
        subtitle={`${machines.length} monitored systems`}
        actions={
          <button
            onClick={() => refetch()}
            className="btn-ghost text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        }
      />

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Total', value: machines.length, color: 'text-slate-300' },
          { label: 'Online', value: machines.filter((m) => m.status !== 'offline').length, color: 'text-emerald-400' },
          { label: 'Warning', value: machines.filter((m) => m.status === 'warning').length, color: 'text-amber-400' },
          { label: 'Offline', value: machines.filter((m) => m.status === 'offline').length, color: 'text-slate-500' },
        ].map(({ label, value, color }) => (
          <div key={label} className="card p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className={clsx('font-display text-2xl font-bold mt-1', color)}>{value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search machines…"
            className="w-full rounded-lg border bg-white/5 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-600 outline-none focus:border-accent-500/50 sm:w-64"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
        </div>
        <div className="flex items-center gap-1">
          <span className="text-xs text-slate-500 mr-1">Sort:</span>
          {['name', 'cpu', 'ram', 'status'].map((s) => (
            <button
              key={s}
              onClick={() => setSortBy(s)}
              className={clsx(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors capitalize',
                sortBy === s ? 'bg-accent-500/20 text-accent-400' : 'text-slate-500 hover:text-slate-300'
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex h-40 items-center justify-center">
          <LoadingSpinner />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Server}
          title="No machines found"
          description="Deploy the SysMon agent to start monitoring systems."
        />
      ) : (
        /* Comparison table */
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  {['Machine', 'Status', 'OS', 'CPU', 'RAM', 'Disk', 'Network ↓', 'Risk', 'Last Seen', ''].map((h) => (
                    <th
                      key={h}
                      className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => (
                  <tr
                    key={m.machineId}
                    className="border-b transition-colors hover:bg-white/2"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md bg-accent-500/10">
                          <Server className="h-3.5 w-3.5 text-accent-400" />
                        </div>
                        <div>
                          <p className="font-medium text-white text-sm">{m.machineName}</p>
                          <p className="text-[10px] text-slate-500 font-mono">{m.machineId}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={m.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">{m.os || '—'}</td>
                    <td className="px-4 py-3">
                      <UsageBar value={m.cpu} color="#6366f1" />
                    </td>
                    <td className="px-4 py-3">
                      <UsageBar value={m.ram} color="#14b8a6" />
                    </td>
                    <td className="px-4 py-3">
                      <UsageBar value={m.disk} color="#fbbf24" />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">
                      {m.netIn != null ? `${(m.netIn / 1024).toFixed(0)} KB/s` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <RiskBadge value={null} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {m.lastSeen
                        ? formatDistanceToNow(new Date(m.lastSeen), { addSuffix: true })
                        : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/machines/${m.machineId}`}
                        className="flex items-center gap-1 text-xs text-accent-400 hover:text-accent-300"
                      >
                        Details <ChevronRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
