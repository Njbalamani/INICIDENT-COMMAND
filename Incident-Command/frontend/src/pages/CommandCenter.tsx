import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiGet, apiPatch, apiPost, type Paginated } from '../lib/api';
import { display, formatDate, initials, isActiveStatus, rowsOf, toneFor } from '../lib/format';
import { useLiveEvents } from '../lib/socket';
import type { Incident } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { Avatar, Badge, Button, Card, DataTable, EmptyState, ErrorState, LoadingState, Notice, ProgressBar, SectionHeader, StatCard, type Column } from '../components/UI';

export function CommandCenter() {
  const toast = useToast();
  const { events, connected, lastEvent } = useLiveEvents();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [escalations, setEscalations] = useState<unknown[]>([]);
  const [communications, setCommunications] = useState<unknown[]>([]);
  const [notifications, setNotifications] = useState<unknown[]>([]);
  const [assignments, setAssignments] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      apiGet<Paginated<Incident> | Incident[]>('/api/incidents/?page_size=50'),
      apiGet<Paginated<unknown> | unknown[]>('/api/escalations/?page_size=50'),
      apiGet<Paginated<unknown> | unknown[]>('/api/communications/?page_size=10'),
      apiGet<Paginated<unknown> | unknown[]>('/api/notifications/?page_size=20'),
      apiGet<Paginated<unknown> | unknown[]>('/api/incident-assignments/?page_size=50')
    ]);
    if (results[0].status === 'fulfilled') setIncidents(rowsOf(results[0].value));
    else setError(results[0].reason instanceof Error ? results[0].reason.message : 'Unable to load incidents');
    if (results[1].status === 'fulfilled') setEscalations(rowsOf(results[1].value));
    if (results[2].status === 'fulfilled') setCommunications(rowsOf(results[2].value));
    if (results[3].status === 'fulfilled') setNotifications(rowsOf(results[3].value));
    if (results[4].status === 'fulfilled') setAssignments(rowsOf(results[4].value));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const acknowledge = async (id: string | number) => {
    try {
      await apiPost(`/api/incidents/${id}/acknowledge/`, {});
      toast.success('Incident acknowledged.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to acknowledge');
    }
  };

  const markRead = async (id: unknown) => {
    try {
      await apiPatch(`/api/notifications/${id}/`, { is_read: true });
      setNotifications((current) => current.map((item) => {
        const entry = item as Record<string, unknown>;
        return entry.id === id ? { ...entry, is_read: true } : entry;
      }));
      toast.success('Notification marked as read.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to update notification');
    }
  };

  const markAllRead = async () => {
    try {
      await apiPost('/api/notifications/mark-all-read/', {});
      setNotifications((current) => current.map((item) => ({ ...(item as Record<string, unknown>), is_read: true })));
      toast.success('All notifications marked as read.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to mark all as read');
    }
  };

  const active = incidents.filter((incident) => isActiveStatus(incident.status));
  const critical = active.filter((incident) => String(incident.severity || '').toLowerCase() === 'critical');
  const unread = notifications.filter((item) => !(item as { is_read?: boolean }).is_read);

  const incidentColumns: Column<Incident>[] = [
    { key: 'title', header: 'Incident', render: (row) => <div><Link className="row-link" to={`/incidents/${row.id}`}>{display(row.title, 'Untitled incident')}</Link><span className="cell-sub">{formatDate(row.created_at || row.created, true)}</span></div> },
    { key: 'severity', header: 'Severity', render: (row) => <Badge tone={toneFor(row.severity)}>{display(row.severity, '—')}</Badge> },
    { key: 'status', header: 'Status', render: (row) => <Badge tone={toneFor(row.status)}>{display(row.status, 'Open')}</Badge> },
    { key: 'department', header: 'Department', render: (row) => display(row.department) },
    { key: 'action', header: 'Command', render: (row) => isActiveStatus(row.status) ? <Button size="sm" variant="secondary" onClick={() => void acknowledge(row.id)}>Acknowledge</Button> : <span className="muted">Closed</span> }
  ];

  return (
    <div className="page-stack">
      <SectionHeader
        title="Command center"
        subtitle="Real-time situational awareness for active incidents and response teams."
        actions={<div className="header-actions"><Badge tone={connected ? 'green' : 'amber'}>{connected ? 'WebSocket live' : 'Reconnecting'}</Badge><Button size="sm" variant="secondary" onClick={() => void load()}>Refresh</Button></div>}
      />

      {error && <ErrorState message={error} onRetry={() => void load()} />}
      {loading && !incidents.length ? <LoadingState message="Establishing operational picture…" /> : (
        <div className="stat-grid stat-grid-four">
          <StatCard label="Active incidents" value={String(active.length)} tone="amber" note="Live incident queue" />
          <StatCard label="Critical" value={String(critical.length)} tone="red" note="Highest severity" />
          <StatCard label="Open escalations" value={String(escalations.length)} tone="purple" note="Awaiting executive attention" />
          <StatCard label="Unread notifications" value={String(unread.length)} tone="blue" note="Requires acknowledgement" />
        </div>
      )}

      <div className="command-grid">
        <Card title="Active incidents" subtitle="Acknowledge and drive the response" actions={<Link className="text-link" to="/incidents">Full queue</Link>}>
          <DataTable columns={incidentColumns} rows={active.slice(0, 8)} loading={loading} empty="No active incidents. The command queue is clear." keyOf={(row) => row.id} />
        </Card>
        <Card title="Live event feed" subtitle={lastEvent ? 'Most recent event highlighted' : 'Waiting for incoming events'}>
          {events.length ? (
            <div className="event-list">
              {events.slice(0, 10).map((event, index) => (
                <div className="event-item" key={`${event.timestamp || index}`}>
                  <Badge tone={toneFor(event.type)}>{display(event.type, 'Event')}</Badge>
                  <p>{display(event.message, 'Incident state updated')}</p>
                  <span>{display(event.incident_id, '')}</span>
                </div>
              ))}
            </div>
          ) : <EmptyState title="No events received" message="Incident updates will stream here automatically." />}
        </Card>
      </div>

      <div className="command-grid command-grid-lower">
        <Card title="Critical alerts & escalations" subtitle="Escalated incidents requiring leadership awareness">
          {escalations.length ? (
            <div className="alert-list">
              {escalations.map((entry, index) => {
                const item = entry as Record<string, unknown>;
                return (
                  <div className="alert-item" key={String(item.id ?? index)}>
                    <div className="alert-icon">!</div>
                    <div><strong>{display(item.reason || item.title || item.incident, 'Escalation')}</strong><p>{display(item.description || item.message, 'Escalated for command review')}</p><span>{formatDate(item.created_at, true)}</span></div>
                    <Badge tone={toneFor(item.level || item.to_level)}>Level {display(item.level || item.to_level, '—')}</Badge>
                  </div>
                );
              })}
            </div>
          ) : <EmptyState title="No escalations" message="Escalated incidents will surface here." />}
        </Card>
        <Card title="Team assignments" subtitle="Current responder allocation">
          {assignments.length ? (
            <div className="team-list">
              {assignments.slice(0, 8).map((entry, index) => {
                const item = entry as Record<string, unknown>;
                return (
                  <div className="team-row" key={String(item.id ?? index)}>
                    <Avatar name={initials(display(item.user || item.user_id, '?'))} />
                    <div><strong>{display(item.user || item.user_id, 'Responder')}</strong><span>{display(item.incident, 'Incident')}</span></div>
                    <Badge tone={toneFor(item.role)}>{display(item.role, 'Responder')}</Badge>
                  </div>
                );
              })}
            </div>
          ) : <EmptyState title="No active assignments" message="Assign responders from an incident record." />}
        </Card>
      </div>

      <div className="command-grid command-grid-lower">
        <Card title="Communication history" subtitle="Latest organization announcements" actions={<Link className="text-link" to="/communications">Open center</Link>}>
          {communications.length ? (
            <div className="communication-list">
              {communications.slice(0, 5).map((entry, index) => {
                const item = entry as Record<string, unknown>;
                return <div className="communication-row" key={String(item.id ?? index)}><div><strong>{display(item.title || item.subject, 'Communication')}</strong><span>{display(item.message || item.body, '')}</span></div><span>{formatDate(item.created_at || item.published_at)}</span></div>;
              })}
            </div>
          ) : <EmptyState message="No communications have been published." />}
        </Card>
        <Card title="Notifications" subtitle="Personal and team alerts" actions={unread.length ? <Button size="sm" variant="ghost" onClick={() => void markAllRead()}>Mark all read</Button> : undefined}>
          {notifications.length ? (
            <div className="notification-list">
              {notifications.slice(0, 6).map((entry, index) => {
                const item = entry as Record<string, unknown>;
                const read = Boolean(item.is_read || item.read);
                return (
                  <div className={`notification-row ${read ? '' : 'notification-unread'}`} key={String(item.id ?? index)}>
                    <div><strong>{display(item.title || item.message, 'Notification')}</strong><span>{formatDate(item.created_at, true)}</span></div>
                    {!read && <Button size="sm" variant="ghost" onClick={() => void markRead(item.id)}>Mark read</Button>}
                  </div>
                );
              })}
            </div>
          ) : <EmptyState message="You have no notifications." />}
        </Card>
      </div>

      {critical.length > 0 && <Notice kind="warning">{critical.length} critical incident{critical.length === 1 ? '' : 's'} are active. {lastEvent ? `Latest event: ${display(lastEvent.message, 'state updated')}` : 'Monitor the live feed for updates.'}</Notice>}
      <ProgressBar value={active.length ? Math.round((critical.length / active.length) * 100) : 0} tone="red" />
    </div>
  );
}
