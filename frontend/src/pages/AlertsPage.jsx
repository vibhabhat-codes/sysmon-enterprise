import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCircle, Filter, RefreshCw, AlertTriangle, X } from 'lucide-react';
import { PageHeader, SeverityBadge, LoadingSpinner, EmptyState } from '../components/ui';
import { alertsAPI } from '../services/api';
import { format, formatDistanceToNow } from 'date-fns';
import { getSocket } from '../services/socket';
import toast from 'react-hot-toast';
import clsx from 'clsx';

const typeLabels = {
  cpu_high: 'CPU High',
  ram_high: 'RAM High',
  disk_high: 'Disk High',
  network_spike: 'Network Spike',
  offline: 'Machine Offline',
  memory_leak: 'Memory Leak',
  predictive: 'Predictive Alert',
  anomaly: 'Anomaly',
};

const typeIcons = {
  cpu_high: '🔥',
  ram_high: '💾',
  disk_high: '💿',
  network_spike: '📡',
  offline: '🔌',
  memory_leak: '🕳️',
  predictive: '🤖',
  anomaly: '⚡',
};

export default function AlertsPage() {
  const queryClient = useQueryClient();
  const [severity, setSeverity] = useState('all');
  const [resolved, setResolved] = useState('false');
  const [page, setPage] = useState(1);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['alerts', severity, resolved, page],
    queryFn: () =>
      alertsAPI
        .list({
          severity: severity !== 'all' ? severity : undefined,
          resolved,
          limit: 25,
          page,
        })
        .then((r) => r.data),
    refetchInterval: 20000,
  });

  const { data: summary } = useQuery({
    queryKey: ['alert-summary'],
    queryFn: () => alertsAPI.summary().then((r) => r.data.summary),
    refetchInterval: 15000,
  });

  // Real-time new alert listener
  React.useEffect(() => {
    const socket = getSocket();
    const handler = () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['alert-summary'] });
    };
    socket.on('alert:new', handler);
    return () => socket.off('alert:new', handler);
  }, [queryClient]);

  const resolveMutation = useMutation({
    mutationFn: (id) => alertsAPI.resolve(id),
    onSuccess: () => {
      toast.success('Alert resolved');
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['alert-summary'] });
    },
    onError: () => toast.error('Failed to resolve alert'),
  });

  const resolveAllMutation = useMutation({
    mutationFn: () => alertsAPI.resolveAll(),
    onSuccess: () => {
      toast.success('All active alerts resolved');
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['alert-summary'] });
    },
  });

  const alerts = data?.alerts || [];
  const total = data?.total || 0;
  const pages = data?.pages || 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alert Center"
        subtitle="Monitor and manage system alerts"
        actions={
          <div className="flex items-center gap-2">
            <button onClick={() => refetch()} className="btn-ghost text-xs">
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            {resolved === 'false' && alerts.length > 0 && (
              <button
                onClick={() => resolveAllMutation.mutate()}
                disabled={resolveAllMutation.isPending}
                className="btn-primary text-xs py-1.5"
              >
                <CheckCircle className="h-3.5 w-3.5" /> Resolve All
              </button>
            )}
          </div>
        }
      />

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: 'Total Active', value: summary?.total ?? 0, color: 'text-slate-300' },
          { label: 'Low', value: summary?.low ?? 0, color: 'text-sky-400' },
          { label: 'Medium', value: summary?.medium ?? 0, color: 'text-amber-400' },
          { label: 'High', value: summary?.high ?? 0, color: 'text-orange-400' },
          { label: 'Critical', value: summary?.critical ?? 0, color: 'text-rose-400' },
        ].map(({ label, value, color }) => (
          <div key={label} className="card p-3 text-center">
            <p className={clsx('font-display text-2xl font-bold', color)}>{value}</p>
            <p className="text-[10px] text-slate-500 mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-lg border p-1" style={{ borderColor: 'var(--border-subtle)' }}>
          {['all', 'low', 'medium', 'high', 'critical'].map((s) => (
            <button
              key={s}
              onClick={() => { setSeverity(s); setPage(1); }}
              className={clsx(
                'rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors',
                severity === s ? 'bg-accent-500/20 text-accent-400' : 'text-slate-500 hover:text-slate-300'
              )}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 rounded-lg border p-1" style={{ borderColor: 'var(--border-subtle)' }}>
          {[
            { value: 'false', label: 'Active' },
            { value: 'true', label: 'Resolved' },
            { value: 'all', label: 'All' },
          ].map(({ value, label }) => (
            <button
              key={value}
              onClick={() => { setResolved(value); setPage(1); }}
              className={clsx(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                resolved === value ? 'bg-accent-500/20 text-accent-400' : 'text-slate-500 hover:text-slate-300'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">{total} alerts</span>
      </div>

      {/* Alerts list */}
      {isLoading ? (
        <div className="flex h-40 items-center justify-center"><LoadingSpinner /></div>
      ) : alerts.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={resolved === 'false' ? 'No active alerts' : 'No alerts found'}
          description={resolved === 'false' ? 'All systems are running normally.' : 'No alerts match the current filters.'}
        />
      ) : (
        <div className="space-y-2">
          {alerts.map((alert) => (
            <div
              key={alert._id}
              className={clsx(
                'card px-4 py-3 transition-all',
                alert.resolved && 'opacity-60'
              )}
            >
              <div className="flex items-start gap-3">
                <span className="text-xl flex-shrink-0 mt-0.5">
                  {typeIcons[alert.type] || '⚠️'}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <SeverityBadge severity={alert.severity} />
                    <span className="text-xs font-medium text-slate-300">
                      {typeLabels[alert.type] || alert.type}
                    </span>
                    <span className="text-xs text-slate-500">·</span>
                    <span className="text-xs text-slate-500">{alert.machineName}</span>
                    {alert.resolved && (
                      <span className="badge badge-online text-[10px]">Resolved</span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-300">{alert.message}</p>
                  <p className="mt-1 text-[10px] text-slate-600">
                    {format(new Date(alert.createdAt), 'MMM d, yyyy HH:mm:ss')} ·{' '}
                    {formatDistanceToNow(new Date(alert.createdAt), { addSuffix: true })}
                  </p>
                </div>
                {!alert.resolved && (
                  <button
                    onClick={() => resolveMutation.mutate(alert._id)}
                    disabled={resolveMutation.isPending}
                    className="flex-shrink-0 flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-emerald-400 transition-colors hover:bg-emerald-500/10"
                    title="Resolve alert"
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    Resolve
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="btn-ghost text-xs py-1 px-3 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs text-slate-500">Page {page} of {pages}</span>
          <button
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            disabled={page === pages}
            className="btn-ghost text-xs py-1 px-3 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
