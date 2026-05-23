import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Cpu, Server, RefreshCw, MemoryStick } from 'lucide-react';
import { PageHeader, LoadingSpinner, EmptyState } from '../components/ui';
import { machinesAPI, processesAPI } from '../services/api';
import { getSocket, subscribeToMachine } from '../services/socket';
import { formatDistanceToNow } from 'date-fns';
import clsx from 'clsx';

function ProcessBar({ value, max = 100, color }) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/5">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="font-mono text-xs text-slate-300">{value?.toFixed(1)}%</span>
    </div>
  );
}

export default function ProcessesPage() {
  const [selectedMachineId, setSelectedMachineId] = useState(null);
  const [sortBy, setSortBy] = useState('cpu');
  const [liveProcesses, setLiveProcesses] = useState(null);

  const { data: machinesData } = useQuery({
    queryKey: ['machines'],
    queryFn: () => machinesAPI.list().then((r) => r.data),
  });

  const machines = machinesData?.machines || [];

  useEffect(() => {
    if (!selectedMachineId && machines.length > 0) {
      setSelectedMachineId(machines[0].machineId);
    }
  }, [machines]);

  const { data: processData, isLoading, refetch } = useQuery({
    queryKey: ['processes', selectedMachineId],
    queryFn: () => processesAPI.top(selectedMachineId).then((r) => r.data),
    enabled: !!selectedMachineId,
    refetchInterval: 15000,
  });

  // Live process updates via socket
  useEffect(() => {
    if (!selectedMachineId) return;
    subscribeToMachine(selectedMachineId);
    const socket = getSocket();
    const handler = ({ machineId, processes }) => {
      if (machineId === selectedMachineId) {
        setLiveProcesses(processes);
      }
    };
    socket.on('processes:update', handler);
    return () => socket.off('processes:update', handler);
  }, [selectedMachineId]);

  const processes = liveProcesses || (sortBy === 'cpu' ? processData?.topByCpu : processData?.topByMemory) || [];
  const sortedProcesses = [...processes].sort((a, b) =>
    sortBy === 'cpu' ? b.cpu - a.cpu : b.memory - a.memory
  );

  // Root cause suggestions
  const suggestions = [];
  const topCpu = sortedProcesses.find((p) => p.cpu > 30);
  if (topCpu) suggestions.push(`High CPU likely caused by "${topCpu.name}" (${topCpu.cpu.toFixed(1)}%)`);
  const topMem = [...processes].sort((a, b) => b.memory - a.memory)[0];
  if (topMem && topMem.memory > 20) suggestions.push(`High RAM usage linked to "${topMem.name}" (${topMem.memory.toFixed(1)}%)`);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Process Monitor"
        subtitle="Top resource-consuming processes"
        actions={
          <button onClick={() => refetch()} className="btn-ghost text-xs">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        }
      />

      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-slate-500" />
          <select
            value={selectedMachineId || ''}
            onChange={(e) => { setSelectedMachineId(e.target.value); setLiveProcesses(null); }}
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
        <div className="flex items-center gap-1 rounded-lg border p-1" style={{ borderColor: 'var(--border-subtle)' }}>
          {[{ value: 'cpu', label: 'Sort by CPU', icon: Cpu }, { value: 'memory', label: 'Sort by Memory', icon: MemoryStick }].map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              onClick={() => setSortBy(value)}
              className={clsx(
                'flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors',
                sortBy === value ? 'bg-accent-500/20 text-accent-400' : 'text-slate-500 hover:text-slate-300'
              )}
            >
              <Icon className="h-3 w-3" /> {label}
            </button>
          ))}
        </div>
      </div>

      {/* Root cause suggestions */}
      {suggestions.length > 0 && (
        <div className="rounded-lg border p-4 bg-amber-500/5" style={{ borderColor: 'rgba(251,191,36,0.2)' }}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-400">🤖 Root Cause Suggestions</p>
          <ul className="space-y-1">
            {suggestions.map((s, i) => (
              <li key={i} className="text-sm text-slate-300">• {s}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Process table */}
      {isLoading ? (
        <div className="flex h-40 items-center justify-center"><LoadingSpinner /></div>
      ) : sortedProcesses.length === 0 ? (
        <EmptyState
          icon={Cpu}
          title="No process data"
          description="The agent hasn't sent process data yet. It's collected every 30 seconds."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-500">#</th>
                  <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-500">Process</th>
                  <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-500">PID</th>
                  <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-500">CPU Usage</th>
                  <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-500">Memory</th>
                  <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-500">Status</th>
                </tr>
              </thead>
              <tbody>
                {sortedProcesses.map((proc, idx) => (
                  <tr
                    key={`${proc.pid}-${idx}`}
                    className="border-b transition-colors hover:bg-white/2"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="px-4 py-3 text-xs text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md bg-accent-500/10 text-xs text-accent-400 font-mono">
                          {proc.name?.[0]?.toUpperCase() || '?'}
                        </div>
                        <span className="font-medium text-slate-200 text-sm truncate max-w-[160px]">{proc.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{proc.pid}</td>
                    <td className="px-4 py-3">
                      <ProcessBar value={proc.cpu} color="#6366f1" />
                    </td>
                    <td className="px-4 py-3">
                      <ProcessBar value={proc.memory} color="#14b8a6" />
                    </td>
                    <td className="px-4 py-3">
                      <span className={clsx(
                        'badge text-[10px]',
                        proc.status === 'running' ? 'badge-online' :
                        proc.status === 'sleeping' ? 'badge-offline' : 'badge-warning'
                      )}>
                        {proc.status}
                      </span>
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
