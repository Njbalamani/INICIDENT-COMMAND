import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiGet, type Paginated } from '../lib/api';
import { display, formatDate, rowsOf, toneFor } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, LoadingState, SectionHeader, Select, type Column } from '../components/UI';

type AuditFilters = { action: string; entity_type: string; search: string };

const initialFilters: AuditFilters = { action: '', entity_type: '', search: '' };
const actions = ['', 'create', 'update', 'delete', 'export', 'login', 'download'];
const entityTypes = ['', 'incident', 'communication', 'notification', 'user', 'organization', 'evidence', 'auditlog'];

export function Audit() {
  const toast = useToast();
  const [rows, setRows] = useState<unknown[]>([]);
  const [filters, setFilters] = useState<AuditFilters>(initialFilters);
  const [applied, setApplied] = useState<AuditFilters>(initialFilters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const query = (values: AuditFilters) => {
    const params = new URLSearchParams({ page_size: '100' });
    if (values.action) params.set('action', values.action);
    if (values.entity_type) params.set('entity_type', values.entity_type);
    if (values.search) params.set('search', values.search);
    return params.toString();
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiGet<Paginated<unknown> | unknown[]>(`/api/audit-logs/?${query(applied)}`);
      setRows(rowsOf(result));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load audit trail');
    } finally {
      setLoading(false);
    }
  }, [applied]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyFilters = (event: FormEvent) => {
    event.preventDefault();
    setApplied(filters);
  };

  const clearFilters = () => {
    setFilters(initialFilters);
    setApplied(initialFilters);
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const params = query(applied);
      await apiDownload(`/api/audit-logs/export/?${params}`, 'incidentcommand-audit-log.csv');
      toast.success('Audit log exported as CSV.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to export audit log');
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<Record<string, unknown>>[] = [
    { key: 'created_at', header: 'Timestamp', render: (row) => formatDate(row.created_at, true) },
    { key: 'user', header: 'User', render: (row) => display(row.user_name || row.user, 'System') },
    { key: 'action', header: 'Action', render: (row) => <Badge tone={toneFor(display(row.action, 'neutral'))}>{display(row.action, '—')}</Badge> },
    { key: 'entity', header: 'Entity', render: (row) => <div><strong>{display(row.entity_type, '—')}</strong><span className="cell-sub">{display(row.entity_id, '')}</span></div> },
    { key: 'ip', header: 'IP address', render: (row) => display(row.ip_address, '—') },
    { key: 'metadata', header: 'Metadata', render: (row) => <code className="audit-metadata">{JSON.stringify(row.metadata ?? {})}</code> }
  ];

  return (
    <div className="page-stack">
      <SectionHeader
        title="Audit trail"
        subtitle="Immutable activity history for this organization."
        actions={<Button variant="secondary" loading={exporting} onClick={() => void exportCsv()}>Export CSV</Button>}
      />
      {error && <ErrorState message={error} onRetry={() => void load()} />}

      <Card title="Filter activity" subtitle="Narrow the trail before exporting a CSV snapshot">
        <form className="filter-bar" onSubmit={applyFilters}>
          <Field label="Action"><Select value={filters.action} onChange={(event) => setFilters({ ...filters, action: event.target.value })}>{actions.map((action) => <option key={action || 'all'} value={action}>{action || 'All actions'}</option>)}</Select></Field>
          <Field label="Entity type"><Select value={filters.entity_type} onChange={(event) => setFilters({ ...filters, entity_type: event.target.value })}>{entityTypes.map((entity) => <option key={entity || 'all'} value={entity}>{entity || 'All entities'}</option>)}</Select></Field>
          <Field label="Search"><Input value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} placeholder="Action, entity, or ID" /></Field>
          <div className="filter-actions"><Button type="submit">Apply</Button><Button variant="ghost" type="button" onClick={clearFilters}>Clear</Button></div>
        </form>
      </Card>

      <Card title="Activity log" subtitle={`${rows.length} matching event${rows.length === 1 ? '' : 's'}`}>
        {loading ? <LoadingState /> : (
          rows.length ? (
            <DataTable columns={columns} rows={rows as Record<string, unknown>[]} empty="No audit events match these filters." keyOf={(row, index) => String(row.id ?? index)} />
          ) : <EmptyState title="No matching events" message="Adjust the filters or export the full organization trail." />
        )}
      </Card>
    </div>
  );
}
