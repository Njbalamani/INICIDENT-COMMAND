import { useCallback, useEffect, useState } from 'react';
import { apiGet } from '../lib/api';
import { display, formatNumber, progressOf } from '../lib/format';
import type { DepartmentPoint, RecoveryPoint, Summary, TrendPoint } from '../lib/types';
import { DepartmentChart, RecoveryChart, StatusChart, TrendChart } from '../components/Charts';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, SectionHeader, StatCard } from '../components/UI';

export function Analytics() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [departments, setDepartments] = useState<DepartmentPoint[]>([]);
  const [recovery, setRecovery] = useState<RecoveryPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      apiGet<Summary>('/api/analytics/summary/'),
      apiGet<TrendPoint[]>('/api/analytics/trends/'),
      apiGet<DepartmentPoint[]>('/api/analytics/departments/'),
      apiGet<RecoveryPoint[]>('/api/analytics/recovery/')
    ]);
    if (results[0].status === 'fulfilled') setSummary(results[0].value);
    else setError(results[0].reason instanceof Error ? results[0].reason.message : 'Unable to load analytics summary');
    if (results[1].status === 'fulfilled') setTrends(results[1].value || []);
    if (results[2].status === 'fulfilled') setDepartments(results[2].value || []);
    if (results[3].status === 'fulfilled') setRecovery(results[3].value || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const active = Number(summary?.active_incidents) || 0;
  const resolved = Number(summary?.resolved_incidents) || 0;
  const other = Math.max(0, (Number(summary?.total_incidents) || 0) - active - resolved);
  const statusLabels = ['Active', 'Resolved', 'Other'];
  const statusValues = [active, resolved, other];

  return (
    <div className="page-stack">
      <SectionHeader title="Analytics" subtitle="Operational intelligence derived directly from live API data." actions={<Button size="sm" variant="secondary" onClick={() => void load()}>Refresh</Button>} />
      {error && <ErrorState message={error} onRetry={() => void load()} />}
      {loading && !summary ? <LoadingState message="Computing operational analytics…" /> : (
        <div className="stat-grid stat-grid-six">
          <StatCard label="Total incidents" value={formatNumber(summary?.total_incidents)} tone="purple" />
          <StatCard label="Active" value={formatNumber(summary?.active_incidents)} tone="amber" />
          <StatCard label="Critical" value={formatNumber(summary?.critical_incidents)} tone="red" />
          <StatCard label="Resolved" value={formatNumber(summary?.resolved_incidents)} tone="green" />
          <StatCard label="MTTA (hours)" value={formatNumber(summary?.mtta_hours)} tone="blue" />
          <StatCard label="MTTR (hours)" value={formatNumber(summary?.mttr_hours)} tone="blue" />
        </div>
      )}

      <div className="chart-grid">
        <Card title="Incident trends" subtitle="Reported incidents by period" actions={<Badge tone="purple">{trends.length} periods</Badge>}>
          {trends.length ? <TrendChart labels={trends.map((point) => display(point.label))} values={trends.map((point) => Number(point.count) || 0)} /> : <EmptyState message="No trend series are available." />}
        </Card>
        <Card title="Incident status mix" subtitle="Derived from the live summary endpoint">
          {Number(summary?.total_incidents) ? <StatusChart labels={statusLabels} values={statusValues} /> : <EmptyState message="No summary counts are available." />}
        </Card>
      </div>

      <div className="chart-grid">
        <Card title="Department load" subtitle="Incident distribution by department">
          {departments.length ? <DepartmentChart labels={departments.map((point) => display(point.department))} values={departments.map((point) => Number(point.count) || 0)} /> : <EmptyState message="No departmental data is available." />}
        </Card>
        <Card title="Recovery performance" subtitle="Completion progress by recovery plan">
          {recovery.length ? <RecoveryChart labels={recovery.map((point) => display(point.plan))} values={recovery.map((point) => progressOf(point.progress))} /> : <EmptyState message="No recovery analytics are available." />}
        </Card>
      </div>

      <Card title="Recovery plan detail" subtitle="Task completion reported by the analytics service">
        {recovery.length ? (
          <div className="recovery-detail-list">
            {recovery.map((point, index) => (
              <div className="recovery-detail-row" key={`${point.plan}-${index}`}>
                <strong>{display(point.plan, 'Recovery plan')}</strong>
                <span>{display(point.tasks)} of {display(point.total)} tasks complete</span>
                <Badge tone={progressOf(point.progress) >= 80 ? 'green' : 'blue'}>{progressOf(point.progress)}%</Badge>
              </div>
            ))}
          </div>
        ) : <EmptyState message="Recovery plan analytics will appear once plans and tasks exist." />}
      </Card>
    </div>
  );
}
