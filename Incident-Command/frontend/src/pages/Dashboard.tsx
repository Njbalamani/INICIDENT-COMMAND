import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiGet, type Paginated } from '../lib/api';
import { display, formatDate, formatNumber, isActiveStatus, toneFor } from '../lib/format';
import { useLiveEvents } from '../lib/socket';
import type { Incident, Summary, TrendPoint } from '../lib/types';
import { TrendChart } from '../components/Charts';
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, LoadingState, SectionHeader, StatCard, type Column } from '../components/UI';

function errorText(cause: unknown): string {
  return cause instanceof Error ? cause.message : 'Unexpected error';
}

export function Dashboard() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { events, connected, lastEvent } = useLiveEvents();
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const [summaryResult, incidentResult, trendResult] = await Promise.allSettled([
      apiGet<Summary>('/api/analytics/summary/'),
      apiGet<Paginated<Incident>>('/api/incidents/?page_size=8&ordering=-created_at'),
      apiGet<TrendPoint[]>('/api/analytics/trends/')
    ]);
    if (summaryResult.status === 'fulfilled') setSummary(summaryResult.value);
    else setError(errorText(summaryResult.reason));
    if (incidentResult.status === 'fulfilled') setIncidents(incidentResult.value.results || []);
    if (trendResult.status === 'fulfilled') setTrends(trendResult.value || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeIncidents = incidents.filter((incident) => isActiveStatus(incident.status));
  const metrics = [
    { label: 'Total incidents', value: summary?.total_incidents, note: 'All recorded incidents', tone: 'purple' as const, icon: '◈' },
    { label: 'Active incidents', value: summary?.active_incidents, note: 'Requires attention', tone: 'amber' as const, icon: '◉' },
    { label: 'Critical incidents', value: summary?.critical_incidents, note: 'Highest severity', tone: 'red' as const, icon: '◆' },
    { label: 'Resolved incidents', value: summary?.resolved_incidents, note: 'Closed out successfully', tone: 'green' as const, icon: '✓' },
    { label: 'MTTA', value: summary?.mtta_hours, note: 'Hours to acknowledge', tone: 'blue' as const, icon: '⏱' },
    { label: 'MTTR', value: summary?.mttr_hours, note: 'Hours to resolution', tone: 'blue' as const, icon: '⏳' }
  ];

  const columns: Column<Incident>[] = [
    { key: 'title', header: 'Incident', render: (row) => <div><strong>{display(row.title, 'Untitled incident')}</strong><span className="cell-sub">{display(row.incident_number || row.code, `#${row.id}`)}</span></div> },
    { key: 'status', header: 'Status', render: (row) => <Badge tone={toneFor(row.status)}>{display(row.status, 'Unknown')}</Badge> },
    { key: 'severity', header: 'Severity', render: (row) => <Badge tone={toneFor(row.severity)}>{display(row.severity, '—')}</Badge> },
    { key: 'created', header: 'Created', render: (row) => formatDate(row.created_at || row.created, true) }
  ];

  return (
    <div className="page-stack">
      <SectionHeader
        title="Command dashboard"
        subtitle="Live operational posture across your incident response program."
        actions={<div className="header-actions"><Badge tone={connected ? 'green' : 'neutral'}>{connected ? 'Live feed active' : 'Feed idle'}</Badge><Button size="sm" variant="secondary" onClick={() => void load()}>Refresh</Button></div>}
      />

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      {loading && !summary ? <LoadingState message="Aggregating operational metrics…" /> : (
        <div className="stat-grid">
          {metrics.map((metric) => (
            <StatCard key={metric.label} label={metric.label} value={formatNumber(metric.value)} note={metric.note} tone={metric.tone} icon={<span className="stat-glyph">{metric.icon}</span>} />
          ))}
        </div>
      )}

      <div className="dashboard-grid">
        <Card title="Active incidents" subtitle="Items currently requiring command attention" actions={<Link className="text-link" to="/incidents">View all</Link>}>
          {loading && !incidents.length ? <LoadingState /> : activeIncidents.length ? (
            <div className="incident-mini-list">
              {activeIncidents.slice(0, 5).map((incident) => (
                <Link className="incident-mini" to={`/incidents/${incident.id}`} key={incident.id}>
                  <span className={`severity-rail severity-${toneFor(incident.severity)}`} />
                  <div><strong>{display(incident.title, 'Untitled incident')}</strong><span>{display(incident.category, 'Uncategorized')} · {formatDate(incident.created_at || incident.created)}</span></div>
                  <Badge tone={toneFor(incident.status)}>{display(incident.status, 'Open')}</Badge>
                </Link>
              ))}
            </div>
          ) : <EmptyState title="No active incidents" message="Active incidents will appear here as soon as they are reported." />}
        </Card>
        <Card title="Incident trend" subtitle="Reported volume over time">
          {trends.length ? <TrendChart labels={trends.map((point) => display(point.label))} values={trends.map((point) => Number(point.count) || 0)} /> : <EmptyState message="No trend data is available yet." />}
        </Card>
      </div>

      <div className="dashboard-grid dashboard-grid-lower">
        <Card title="Recent incidents" subtitle="Most recently updated records" actions={<Link className="text-link" to="/incidents">Manage</Link>}>
          <DataTable columns={columns} rows={incidents.slice(0, 6)} loading={loading} empty="No incidents have been recorded." keyOf={(row) => row.id} onRowClick={(row) => navigate(`/incidents/${row.id}`)} />
        </Card>
        <Card title="Live event stream" subtitle="WebSocket updates from the incident service">
          {events.length ? (
            <div className="event-list compact">
              {events.slice(0, 5).map((event, index) => (
                <div className="event-item" key={`${event.timestamp || event.type || 'event'}-${index}`}>
                  <Badge tone={toneFor(event.type)}>{display(event.type, 'Event')}</Badge>
                  <p>{display(event.message, 'Incident state updated')}</p>
                  <span>{display(event.incident_id, '')}</span>
                </div>
              ))}
            </div>
          ) : <EmptyState title="Awaiting live events" message={lastEvent ? 'Connected to the incident stream.' : 'The WebSocket stream will populate this panel in real time.'} />}
        </Card>
      </div>
    </div>
  );
}
