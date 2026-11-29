import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDelete, apiGet, apiPatch, apiPost, type Paginated } from '../lib/api';
import { display, formatDate, rowsOf, toneFor } from '../lib/format';
import type { User } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, LoadingState, Modal, SectionHeader, Select, Textarea, type Column } from '../components/UI';

type Kind = 'function' | 'bia' | 'plan';
type Editor = { kind: Kind; item?: Record<string, unknown> };
type Choice = { value: string; label: string };

const endpoints: Record<Kind, string> = {
  function: '/api/business-functions/',
  bia: '/api/business-impact-analyses/',
  plan: '/api/continuity-plans/'
};

const titles: Record<Kind, string> = {
  function: 'business function',
  bia: 'impact analysis',
  plan: 'continuity plan'
};

const criticalityChoices: Choice[] = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' }
];

const planStatusChoices: Choice[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'in_review', label: 'In Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'archived', label: 'Archived' }
];

function field(form: Record<string, string>, key: string): string {
  return form[key] || '';
}

function nestedId(value: unknown): string {
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    return object.id !== undefined ? String(object.id) : display(object, '');
  }
  return value === null || value === undefined ? '' : String(value);
}

export function Continuity() {
  const toast = useToast();
  const [functions, setFunctions] = useState<unknown[]>([]);
  const [bias, setBias] = useState<unknown[]>([]);
  const [plans, setPlans] = useState<unknown[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [dependencies, setDependencies] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      apiGet<Paginated<unknown> | unknown[]>('/api/business-functions/?page_size=100'),
      apiGet<Paginated<unknown> | unknown[]>('/api/business-impact-analyses/?page_size=100'),
      apiGet<Paginated<unknown> | unknown[]>('/api/continuity-plans/?page_size=100'),
      apiGet<Paginated<User> | User[]>('/api/auth/users/?page_size=100')
    ]);
    if (results[0].status === 'fulfilled') setFunctions(rowsOf(results[0].value));
    else setError(results[0].reason instanceof Error ? results[0].reason.message : 'Unable to load business functions');
    if (results[1].status === 'fulfilled') setBias(rowsOf(results[1].value));
    if (results[2].status === 'fulfilled') setPlans(rowsOf(results[2].value));
    if (results[3].status === 'fulfilled') setUsers(rowsOf(results[3].value));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openEditor = (kind: Kind, item?: Record<string, unknown>) => {
    setEditor({ kind, item });
    setDependencies(kind === 'function' && item ? ((item.dependencies as unknown[]) || []).map(nestedId) : []);
    if (!item) {
      setForm(kind === 'function'
        ? { criticality: 'high', rto_hours: '0', rpo_hours: '0' }
        : kind === 'bia'
          ? { impact_level: 'high', rto_hours: '0', rpo_hours: '0', financial_impact: '0' }
          : { version: '1.0', status: 'draft' });
      return;
    }
    if (kind === 'function') {
      setForm({
        name: display(item.name, ''),
        code: display(item.code, ''),
        description: display(item.description, ''),
        criticality: display(item.criticality, 'high'),
        owner: nestedId(item.owner),
        rto_hours: display(item.rto_hours, '0'),
        rpo_hours: display(item.rpo_hours, '0')
      });
    } else if (kind === 'bia') {
      setForm({
        business_function: nestedId(item.business_function),
        impact_level: display(item.impact_level, 'high'),
        financial_impact: display(item.financial_impact, '0'),
        operational_impact: display(item.operational_impact, ''),
        assumptions: display(item.assumptions, ''),
        rto_hours: display(item.rto_hours, '0'),
        rpo_hours: display(item.rpo_hours, '0')
      });
    } else {
      setForm({
        business_function: nestedId(item.business_function),
        title: display(item.title, ''),
        version: display(item.version, '1.0'),
        status: display(item.status, 'draft'),
        strategy: display(item.strategy, ''),
        objectives: display(item.objectives, ''),
        review_date: display(item.review_date, '')
      });
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editor) return;
    setSaving(true);
    const numeric = (key: string) => field(form, key) ? Number(field(form, key)) : undefined;
    const bodies: Record<Kind, Record<string, unknown>> = {
      function: {
        name: field(form, 'name'),
        code: field(form, 'code'),
        description: field(form, 'description'),
        criticality: field(form, 'criticality'),
        owner: field(form, 'owner') || undefined,
        rto_hours: numeric('rto_hours') ?? 0,
        rpo_hours: numeric('rpo_hours') ?? 0,
        dependencies
      },
      bia: {
        business_function: field(form, 'business_function'),
        impact_level: field(form, 'impact_level'),
        financial_impact: numeric('financial_impact') ?? 0,
        operational_impact: field(form, 'operational_impact'),
        assumptions: field(form, 'assumptions'),
        rto_hours: numeric('rto_hours') ?? 0,
        rpo_hours: numeric('rpo_hours') ?? 0
      },
      plan: {
        business_function: field(form, 'business_function'),
        title: field(form, 'title'),
        version: field(form, 'version'),
        status: field(form, 'status'),
        strategy: field(form, 'strategy'),
        objectives: field(form, 'objectives'),
        review_date: field(form, 'review_date') || undefined
      }
    };
    const url = editor.item?.id ? `${endpoints[editor.kind]}${editor.item.id}/` : endpoints[editor.kind];
    try {
      const request = editor.item?.id ? apiPatch(url, bodies[editor.kind]) : apiPost(url, bodies[editor.kind]);
      await request;
      toast.success(`${titles[editor.kind]} ${editor.item ? 'updated' : 'created'}.`);
      setEditor(null);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : `Unable to save ${titles[editor.kind]}`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (kind: Kind, item: Record<string, unknown>) => {
    try {
      await apiDelete(`${endpoints[kind]}${item.id}/`);
      toast.success(`${titles[kind]} deleted.`);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : `Unable to delete ${titles[kind]}`);
    }
  };

  const approvePlan = async (item: Record<string, unknown>) => {
    try {
      await apiPost(`/api/continuity-plans/${item.id}/approve/`, {});
      toast.success('Continuity plan approved.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to approve plan');
    }
  };

  const actions = (kind: Kind, item: Record<string, unknown>) => (
    <div className="header-actions">
      <Button size="sm" variant="ghost" onClick={() => openEditor(kind, item)}>Edit</Button>
      {kind === 'plan' && display(item.status) !== 'approved' && <Button size="sm" variant="ghost" onClick={() => void approvePlan(item)}>Approve</Button>}
      <Button size="sm" variant="ghost" onClick={() => void remove(kind, item)}>Delete</Button>
    </div>
  );

  const functionColumns: Column<Record<string, unknown>>[] = [
    { key: 'name', header: 'Function', render: (row) => <div><strong>{display(row.name, 'Unnamed function')}</strong><span className="cell-sub">{display(row.code, '')}</span></div> },
    { key: 'criticality', header: 'Criticality', render: (row) => <Badge tone={toneFor(row.criticality)}>{display(row.criticality, '—')}</Badge> },
    { key: 'owner', header: 'Owner', render: (row) => display(row.owner_name || row.owner, '—') },
    { key: 'objectives', header: 'RTO / RPO', render: (row) => `${display(row.rto_hours, '0')}h / ${display(row.rpo_hours, '0')}h` },
    { key: 'updated', header: 'Updated', render: (row) => formatDate(row.updated_at) },
    { key: 'action', header: '', render: (row) => actions('function', row) }
  ];

  const biaColumns: Column<Record<string, unknown>>[] = [
    { key: 'function', header: 'Business function', render: (row) => <strong>{display(row.business_function_name || row.business_function, 'Unassigned')}</strong> },
    { key: 'impact_level', header: 'Impact level', render: (row) => <Badge tone={toneFor(row.impact_level)}>{display(row.impact_level, '—')}</Badge> },
    { key: 'financial', header: 'Financial impact', render: (row) => display(row.financial_impact, '0') },
    { key: 'operational', header: 'Operational impact', render: (row) => display(row.operational_impact, '') },
    { key: 'objectives', header: 'RTO / RPO', render: (row) => `${display(row.rto_hours, '0')}h / ${display(row.rpo_hours, '0')}h` },
    { key: 'action', header: '', render: (row) => actions('bia', row) }
  ];

  const planColumns: Column<Record<string, unknown>>[] = [
    { key: 'title', header: 'Plan', render: (row) => <div><strong>{display(row.title, 'Unnamed plan')}</strong><span className="cell-sub">{display(row.strategy, '')}</span></div> },
    { key: 'function', header: 'Business function', render: (row) => display(row.business_function_name || row.business_function, '—') },
    { key: 'version', header: 'Version', render: (row) => <Badge tone="purple">v{display(row.version, '—')}</Badge> },
    { key: 'status', header: 'Status', render: (row) => <Badge tone={toneFor(row.status)}>{display(row.status, 'draft')}</Badge> },
    { key: 'approved', header: 'Approved by', render: (row) => display(row.approved_by_name || row.approved_by, '—') },
    { key: 'review', header: 'Review date', render: (row) => formatDate(row.review_date) },
    { key: 'action', header: '', render: (row) => actions('plan', row) }
  ];

  return (
    <div className="page-stack">
      <SectionHeader title="Business continuity" subtitle="Keep critical functions mapped, analyzed and covered by versioned plans." actions={<Button onClick={() => openEditor('plan')}>+ New continuity plan</Button>} />
      {error && <ErrorState message={error} onRetry={() => void load()} />}
      {loading ? <LoadingState /> : (
        <>
          <div className="continuity-overview">
            <Card title="Business functions"><div className="mini-metrics"><span><strong>{functions.length}</strong> functions</span><span><strong>{bias.length}</strong> impact analyses</span><span><strong>{plans.length}</strong> continuity plans</span></div></Card>
            <Card title="Plan currency"><p className="muted">Approval, review dates, and RTO/RPO values are read directly from your continuity records.</p></Card>
          </div>
          <Card title="Business functions" subtitle="Critical services and their owners" actions={<Button size="sm" variant="secondary" onClick={() => openEditor('function')}>+ Add function</Button>}>
            <DataTable columns={functionColumns} rows={functions as Record<string, unknown>[]} empty="No business functions have been defined." keyOf={(row, index) => String(row.id ?? index)} />
          </Card>
          <Card title="Business impact analyses" subtitle="Impact, criticality and recovery objectives" actions={<Button size="sm" variant="secondary" onClick={() => openEditor('bia')}>+ Add analysis</Button>}>
            <DataTable columns={biaColumns} rows={bias as Record<string, unknown>[]} empty="No impact analyses are available." keyOf={(row, index) => String(row.id ?? index)} />
          </Card>
          <Card title="Continuity plans" subtitle="Versioned strategies with defined approval state" actions={<Button size="sm" variant="secondary" onClick={() => openEditor('plan')}>+ Add plan</Button>}>
            {plans.length ? <DataTable columns={planColumns} rows={plans as Record<string, unknown>[]} keyOf={(row, index) => String(row.id ?? index)} /> : <EmptyState title="No continuity plans" message="Create a plan to document how critical functions continue during disruption." />}
          </Card>
        </>
      )}

      <Modal
        open={editor !== null}
        onClose={() => setEditor(null)}
        title={editor ? `${editor.item ? 'Edit' : 'Create'} ${titles[editor.kind]}` : ''}
        footer={<><Button variant="secondary" onClick={() => setEditor(null)}>Cancel</Button><Button form="continuity-form" type="submit" loading={saving}>Save</Button></>}
      >
        <form id="continuity-form" className="form-stack" onSubmit={save}>
          {editor?.kind === 'function' && (
            <>
              <Field label="Function name"><Input value={field(form, 'name')} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></Field>
              <div className="form-row"><Field label="Code"><Input value={field(form, 'code')} onChange={(event) => setForm({ ...form, code: event.target.value })} /></Field><Field label="Criticality"><Select value={field(form, 'criticality')} onChange={(event) => setForm({ ...form, criticality: event.target.value })}>{criticalityChoices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</Select></Field></div>
              <Field label="Owner"><Select value={field(form, 'owner')} onChange={(event) => setForm({ ...form, owner: event.target.value })}><option value="">Unassigned</option>{users.map((user) => <option key={user.id} value={user.id}>{display(user, user.username)}</option>)}</Select></Field>
              <Field label="Description"><Textarea rows={4} value={field(form, 'description')} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
              <div className="form-row"><Field label="RTO (hours)"><Input type="number" min="0" value={field(form, 'rto_hours')} onChange={(event) => setForm({ ...form, rto_hours: event.target.value })} /></Field><Field label="RPO (hours)"><Input type="number" min="0" value={field(form, 'rpo_hours')} onChange={(event) => setForm({ ...form, rpo_hours: event.target.value })} /></Field></div>
              <Field label="Dependencies" hint="Functions this function depends on">
                <div className="checklist-items">
                  {functions.map((entry, index) => {
                    const item = entry as Record<string, unknown>;
                    const id = String(item.id ?? index);
                    if (editor.item && id === String(editor.item.id)) return null;
                    return (
                      <label className="check-row" key={id}>
                        <input type="checkbox" checked={dependencies.includes(id)} onChange={(event) => setDependencies((current) => event.target.checked ? [...current, id] : current.filter((value) => value !== id))} />
                        <span>{display(item.name, 'Function')}</span>
                      </label>
                    );
                  })}
                </div>
              </Field>
            </>
          )}
          {editor?.kind === 'bia' && (
            <>
              <Field label="Business function"><Select value={field(form, 'business_function')} onChange={(event) => setForm({ ...form, business_function: event.target.value })} required><option value="" disabled>Select function</option>{functions.map((item, index) => { const value = item as { id?: string | number }; return <option key={value?.id ?? index} value={value?.id ?? ''}>{display(item, 'Function')}</option>; })}</Select></Field>
              <Field label="Impact level"><Select value={field(form, 'impact_level')} onChange={(event) => setForm({ ...form, impact_level: event.target.value })}>{criticalityChoices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</Select></Field>
              <Field label="Financial impact"><Input type="number" min="0" step="0.01" value={field(form, 'financial_impact')} onChange={(event) => setForm({ ...form, financial_impact: event.target.value })} /></Field>
              <Field label="Operational impact"><Textarea rows={3} value={field(form, 'operational_impact')} onChange={(event) => setForm({ ...form, operational_impact: event.target.value })} /></Field>
              <Field label="Assumptions"><Textarea rows={3} value={field(form, 'assumptions')} onChange={(event) => setForm({ ...form, assumptions: event.target.value })} /></Field>
              <div className="form-row"><Field label="RTO (hours)"><Input type="number" min="0" value={field(form, 'rto_hours')} onChange={(event) => setForm({ ...form, rto_hours: event.target.value })} /></Field><Field label="RPO (hours)"><Input type="number" min="0" value={field(form, 'rpo_hours')} onChange={(event) => setForm({ ...form, rpo_hours: event.target.value })} /></Field></div>
            </>
          )}
          {editor?.kind === 'plan' && (
            <>
              <Field label="Business function"><Select value={field(form, 'business_function')} onChange={(event) => setForm({ ...form, business_function: event.target.value })} required><option value="" disabled>Select function</option>{functions.map((item, index) => { const value = item as { id?: string | number }; return <option key={value?.id ?? index} value={value?.id ?? ''}>{display(item, 'Function')}</option>; })}</Select></Field>
              <Field label="Plan title"><Input value={field(form, 'title')} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></Field>
              <div className="form-row"><Field label="Version"><Input value={field(form, 'version')} onChange={(event) => setForm({ ...form, version: event.target.value })} /></Field><Field label="Status"><Select value={field(form, 'status')} onChange={(event) => setForm({ ...form, status: event.target.value })}>{planStatusChoices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</Select></Field></div>
              <Field label="Strategy"><Textarea rows={3} value={field(form, 'strategy')} onChange={(event) => setForm({ ...form, strategy: event.target.value })} /></Field>
              <Field label="Objectives"><Textarea rows={3} value={field(form, 'objectives')} onChange={(event) => setForm({ ...form, objectives: event.target.value })} /></Field>
              <Field label="Review date"><Input type="date" value={field(form, 'review_date')} onChange={(event) => setForm({ ...form, review_date: event.target.value })} /></Field>
            </>
          )}
        </form>
      </Modal>
    </div>
  );
}
