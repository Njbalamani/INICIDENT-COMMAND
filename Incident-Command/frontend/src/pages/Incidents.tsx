import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiGet, apiPost, type Paginated } from '../lib/api';
import { display, formatDate, pageParams, rowsOf, toneFor } from '../lib/format';
import type { Incident } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, Modal, Pagination, SectionHeader, Select, Textarea, type Column } from '../components/UI';

type Filters = { search: string; status: string; severity: string; category: string; department: string };

const initialFilters: Filters = { search: '', status: '', severity: '', category: '', department: '' };

type Choice = { value: string; label: string };
type IncidentOptions = { severity: Choice[]; status: Choice[] };

type CreateForm = { title: string; description: string; severity: string; category: string; department: string };

const initialCreate: CreateForm = { title: '', description: '', severity: 'medium', category: '', department: '' };
const emptyOptions: IncidentOptions = { severity: [], status: [] };

export function Incidents() {
  const toast = useToast();
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<Incident> | null>(null);
  const [categories, setCategories] = useState<unknown[]>([]);
  const [departments, setDepartments] = useState<unknown[]>([]);
  const [options, setOptions] = useState<IncidentOptions>(emptyOptions);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<CreateForm>(initialCreate);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiGet<Paginated<Incident>>(`/api/incidents/${pageParams(page, filters)}`);
      setData(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load incidents');
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 220);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    void Promise.all([
      apiGet<Paginated<unknown> | unknown[]>('/api/incident-categories/?page_size=100').catch(() => []),
      apiGet<Paginated<unknown> | unknown[]>('/api/departments/?page_size=100').catch(() => []),
      apiGet<IncidentOptions>('/api/incident-options/').catch(() => emptyOptions)
    ]).then(([categoryData, departmentData, optionData]) => {
      setCategories(rowsOf(categoryData));
      setDepartments(rowsOf(departmentData));
      setOptions(optionData);
    });
  }, []);

  const changeFilter = (key: keyof Filters, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      await apiPost('/api/incidents/', {
        title: form.title,
        description: form.description,
        severity: form.severity,
        category: form.category || undefined,
        department: form.department || undefined
      });
      toast.success('Incident created and routed to the queue.');
      setModalOpen(false);
      setForm(initialCreate);
      setPage(1);
      await load();
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Unable to create incident');
    } finally {
      setSaving(false);
    }
  };

  const columns: Column<Incident>[] = [
    { key: 'title', header: 'Incident', render: (row) => <div><Link className="row-link" to={`/incidents/${row.id}`}>{display(row.title, 'Untitled incident')}</Link><span className="cell-sub">{display(row.description, 'No description provided')}</span></div> },
    { key: 'status', header: 'Status', render: (row) => <Badge tone={toneFor(row.status)}>{display(row.status, 'Unknown')}</Badge> },
    { key: 'severity', header: 'Severity', render: (row) => <Badge tone={toneFor(row.severity)}>{display(row.severity, '—')}</Badge> },
    { key: 'category', header: 'Category', render: (row) => display(row.category) },
    { key: 'department', header: 'Department', render: (row) => display(row.department) },
    { key: 'created', header: 'Reported', render: (row) => formatDate(row.created_at || row.created) }
  ];

  return (
    <div className="page-stack">
      <SectionHeader
        title="Incident management"
        subtitle="Search, filter and command the full incident lifecycle."
        actions={<Button onClick={() => setModalOpen(true)}>+ New incident</Button>}
      />

      <Card className="filter-card">
        <div className="filter-grid">
          <Field label="Search">
            <Input value={filters.search} onChange={(event) => changeFilter('search', event.target.value)} placeholder="Title, reference or description" />
          </Field>
          <Field label="Status">
            <Select value={filters.status} onChange={(event) => changeFilter('status', event.target.value)}>
              <option value="">All statuses</option>
              {options.status.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
            </Select>
          </Field>
          <Field label="Severity">
            <Select value={filters.severity} onChange={(event) => changeFilter('severity', event.target.value)}>
              <option value="">All severities</option>
              {['low', 'medium', 'high', 'critical'].map((severity) => <option key={severity} value={severity}>{severity}</option>)}
            </Select>
          </Field>
          <Field label="Category">
            <Select value={filters.category} onChange={(event) => changeFilter('category', event.target.value)}>
              <option value="">All categories</option>
              {categories.map((category, index) => {
                const value = category as { id?: string | number; name?: string };
                return <option key={value?.id ?? index} value={value?.id ?? ''}>{display(value, `Category ${index + 1}`)}</option>;
              })}
            </Select>
          </Field>
          <Field label="Department">
            <Select value={filters.department} onChange={(event) => changeFilter('department', event.target.value)}>
              <option value="">All departments</option>
              {departments.map((department, index) => {
                const value = department as { id?: string | number; name?: string };
                return <option key={value?.id ?? index} value={value?.id ?? ''}>{display(value, `Department ${index + 1}`)}</option>;
              })}
            </Select>
          </Field>
          <div className="filter-actions"><Button variant="ghost" size="sm" onClick={() => { setFilters(initialFilters); setPage(1); }}>Clear filters</Button></div>
        </div>
      </Card>

      <Card>
        {error ? <ErrorState message={error} onRetry={() => void load()} /> : (
          <>
            <DataTable columns={columns} rows={data?.results || []} loading={loading} empty="No incidents match these filters." keyOf={(row) => row.id} />
            {data && <Pagination page={page} count={data.count} onPage={setPage} />}
          </>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create incident"
        subtitle="Open a new incident and assign its initial classification."
        footer={<><Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button><Button form="create-incident" type="submit" loading={saving}>Create incident</Button></>}
      >
        <form id="create-incident" onSubmit={create} className="form-stack">
          <Field label="Title" htmlFor="incident-title"><Input id="incident-title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></Field>
          <Field label="Description" htmlFor="incident-description"><Textarea id="incident-description" rows={4} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
          <div className="form-row">
            <Field label="Severity"><Select value={form.severity} onChange={(event) => setForm({ ...form, severity: event.target.value })}><option value="" disabled>Select severity</option>{options.severity.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select></Field>
            <Field label="Category"><Select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}><option value="">Uncategorized</option>{categories.map((category, index) => { const value = category as { id?: string | number }; return <option key={value?.id ?? index} value={value?.id ?? ''}>{display(category, 'Category')}</option>; })}</Select></Field>
          </div>
          <Field label="Department"><Select value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })}><option value="">No department</option>{departments.map((department, index) => { const value = department as { id?: string | number }; return <option key={value?.id ?? index} value={value?.id ?? ''}>{display(department, 'Department')}</option>; })}</Select></Field>
          {formError && <EmptyState title="Submission failed" message={formError} />}
        </form>
      </Modal>
    </div>
  );
}
