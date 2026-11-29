import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDelete, apiGet, apiPatch, apiPost, type Paginated } from '../lib/api';
import { display, formatDate, localToIso, progressOf, rowsOf, toneFor } from '../lib/format';
import type { RecoveryPoint, User } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, LoadingState, Modal, Notice, ProgressBar, SectionHeader, Select, Textarea, type Column } from '../components/UI';

type Kind = 'plan' | 'task' | 'exercise' | 'report';
type Editor = { kind: Kind; item?: Record<string, unknown> };
type ExerciseReport = { item: Record<string, unknown>; results: string; report: string };
type Choice = { value: string; label: string };

const endpoints: Record<Kind, string> = {
  plan: '/api/recovery-plans/',
  task: '/api/recovery-tasks/',
  exercise: '/api/recovery-exercises/',
  report: '/api/recovery-reports/'
};

const labels: Record<Kind, string> = {
  plan: 'recovery plan',
  task: 'recovery task',
  exercise: 'recovery exercise',
  report: 'recovery report'
};

const planStatusChoices: Choice[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'approved', label: 'Approved' },
  { value: 'archived', label: 'Archived' }
];

const taskStatusChoices: Choice[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'completed', label: 'Completed' }
];

const taskPriorityChoices: Choice[] = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' }
];

const exerciseStatusChoices: Choice[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' }
];

type FormState = {
  title: string;
  description: string;
  status: string;
  recovery_plan: string;
  continuity_plan: string;
  owner: string;
  priority: string;
  assigned_to: string;
  due_at: string;
  notes: string;
  progress: string;
  scheduled_at: string;
  conducted_at: string;
  results: string;
  report: string;
  exercise: string;
  summary: string;
  findings: string;
  recommendations: string;
};

const initialForm: FormState = {
  title: '',
  description: '',
  status: 'draft',
  recovery_plan: '',
  continuity_plan: '',
  owner: '',
  priority: 'medium',
  assigned_to: '',
  due_at: '',
  notes: '',
  progress: '0',
  scheduled_at: '',
  conducted_at: '',
  results: '',
  report: '',
  exercise: '',
  summary: '',
  findings: '',
  recommendations: ''
};

function nestedId(value: unknown): string {
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    return object.id !== undefined ? String(object.id) : '';
  }
  return value === null || value === undefined ? '' : String(value);
}

export function Recovery() {
  const toast = useToast();
  const [plans, setPlans] = useState<unknown[]>([]);
  const [tasks, setTasks] = useState<unknown[]>([]);
  const [exercises, setExercises] = useState<unknown[]>([]);
  const [reports, setReports] = useState<unknown[]>([]);
  const [continuityPlans, setContinuityPlans] = useState<unknown[]>([]);
  const [recoveryMetrics, setRecoveryMetrics] = useState<RecoveryPoint[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [selectedPlan, setSelectedPlan] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [form, setForm] = useState<FormState>(initialForm);
  const [exerciseReport, setExerciseReport] = useState<ExerciseReport | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      apiGet<Paginated<unknown> | unknown[]>('/api/recovery-plans/?page_size=100'),
      apiGet<Paginated<unknown> | unknown[]>('/api/recovery-tasks/?page_size=100'),
      apiGet<Paginated<unknown> | unknown[]>('/api/recovery-exercises/?page_size=100'),
      apiGet<Paginated<unknown> | unknown[]>('/api/recovery-reports/?page_size=100'),
      apiGet<Paginated<unknown> | unknown[]>('/api/continuity-plans/?page_size=100'),
      apiGet<RecoveryPoint[]>('/api/analytics/recovery/'),
      apiGet<Paginated<User> | User[]>('/api/auth/users/?page_size=100')
    ]);
    if (results[0].status === 'fulfilled') setPlans(rowsOf(results[0].value));
    else setError(results[0].reason instanceof Error ? results[0].reason.message : 'Unable to load recovery plans');
    if (results[1].status === 'fulfilled') setTasks(rowsOf(results[1].value));
    if (results[2].status === 'fulfilled') setExercises(rowsOf(results[2].value));
    if (results[3].status === 'fulfilled') setReports(rowsOf(results[3].value));
    if (results[4].status === 'fulfilled') setContinuityPlans(rowsOf(results[4].value));
    if (results[5].status === 'fulfilled') setRecoveryMetrics(results[5].value || []);
    if (results[6].status === 'fulfilled') setUsers(rowsOf(results[6].value));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredTasks = tasks.filter((entry) => !selectedPlan || nestedId((entry as Record<string, unknown>).recovery_plan) === selectedPlan);
  const filteredExercises = exercises.filter((entry) => !selectedPlan || nestedId((entry as Record<string, unknown>).recovery_plan) === selectedPlan);
  const filteredReports = reports.filter((entry) => !selectedPlan || nestedId((entry as Record<string, unknown>).recovery_plan) === selectedPlan);

  const openEditor = (kind: Kind, item?: Record<string, unknown>) => {
    setEditor({ kind, item });
    if (!item) {
      setForm({
        ...initialForm,
        recovery_plan: selectedPlan,
        status: kind === 'task' ? 'planned' : kind === 'exercise' ? 'planned' : 'draft',
        priority: 'medium',
        progress: '0'
      });
      return;
    }
    if (kind === 'plan') {
      setForm({
        ...initialForm,
        title: display(item.title, ''),
        description: display(item.description, ''),
        status: display(item.status, 'draft'),
        owner: nestedId(item.owner),
        continuity_plan: nestedId(item.continuity_plan)
      });
    } else if (kind === 'task') {
      setForm({
        ...initialForm,
        recovery_plan: nestedId(item.recovery_plan),
        title: display(item.title, ''),
        description: display(item.description, ''),
        status: display(item.status, 'planned'),
        priority: display(item.priority, 'medium'),
        assigned_to: nestedId(item.assigned_to),
        due_at: display(item.due_at, ''),
        notes: display(item.notes, ''),
        progress: display(item.progress, '0')
      });
    } else if (kind === 'exercise') {
      setForm({
        ...initialForm,
        recovery_plan: nestedId(item.recovery_plan),
        title: display(item.title, ''),
        scheduled_at: display(item.scheduled_at, ''),
        conducted_at: display(item.conducted_at, ''),
        status: display(item.status, 'planned'),
        results: display(item.results, ''),
        report: display(item.report, '')
      });
    } else {
      setForm({
        ...initialForm,
        recovery_plan: nestedId(item.recovery_plan),
        exercise: nestedId(item.exercise),
        title: display(item.title, ''),
        summary: display(item.summary, ''),
        findings: display(item.findings, ''),
        recommendations: display(item.recommendations, '')
      });
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editor) return;
    if ((editor.kind === 'task' || editor.kind === 'exercise' || editor.kind === 'report') && !form.recovery_plan) {
      toast.error('Select a recovery plan first.');
      return;
    }
    setSaving(true);
    const numeric = (value: string) => value ? Number(value) : undefined;
    const bodies: Record<Kind, Record<string, unknown>> = {
      plan: {
        title: form.title,
        description: form.description,
        status: form.status,
        owner: form.owner || undefined,
        continuity_plan: form.continuity_plan || undefined
      },
      task: {
        recovery_plan: form.recovery_plan,
        title: form.title,
        description: form.description,
        priority: form.priority,
        status: form.status,
        assigned_to: form.assigned_to || undefined,
        progress: numeric(form.progress) ?? 0,
        due_at: localToIso(form.due_at) || undefined,
        notes: form.notes
      },
      exercise: {
        recovery_plan: form.recovery_plan,
        title: form.title,
        scheduled_at: localToIso(form.scheduled_at),
        status: form.status,
        results: form.results,
        report: form.report
      },
      report: {
        recovery_plan: form.recovery_plan,
        exercise: form.exercise || undefined,
        title: form.title,
        summary: form.summary,
        findings: form.findings,
        recommendations: form.recommendations
      }
    };
    const url = editor.item?.id ? `${endpoints[editor.kind]}${editor.item.id}/` : endpoints[editor.kind];
    try {
      const request = editor.item?.id ? apiPatch(url, bodies[editor.kind]) : apiPost(url, bodies[editor.kind]);
      await request;
      toast.success(`Recovery ${labels[editor.kind]} ${editor.item ? 'updated' : 'created'}.`);
      setEditor(null);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : `Unable to save recovery ${labels[editor.kind]}`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (kind: Kind, item: Record<string, unknown>) => {
    try {
      await apiDelete(`${endpoints[kind]}${item.id}/`);
      toast.success(`Recovery ${labels[kind]} deleted.`);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : `Unable to delete recovery ${labels[kind]}`);
    }
  };

  const updateTaskStatus = async (item: Record<string, unknown>, status: string) => {
    try {
      await apiPatch(`/api/recovery-tasks/${item.id}/`, { status });
      toast.success('Recovery task updated.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to update task');
    }
  };

  const completeTask = async (item: Record<string, unknown>) => {
    try {
      await apiPost(`/api/recovery-tasks/${item.id}/complete/`, {});
      toast.success('Recovery task marked complete.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to complete task');
    }
  };

  const completeExercise = async (event: FormEvent) => {
    event.preventDefault();
    if (!exerciseReport) return;
    setSaving(true);
    try {
      await apiPost(`/api/recovery-exercises/${exerciseReport.item.id}/complete/`, {
        results: exerciseReport.results,
        report: exerciseReport.report
      });
      toast.success('Exercise completed and plan test date updated.');
      setExerciseReport(null);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to complete exercise');
    } finally {
      setSaving(false);
    }
  };

  const publishReport = async (item: Record<string, unknown>) => {
    try {
      await apiPost(`/api/recovery-reports/${item.id}/publish/`, {});
      toast.success('Recovery report published.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to publish report');
    }
  };

  const actions = (kind: Kind, item: Record<string, unknown>) => (
    <div className="header-actions">
      <Button size="sm" variant="ghost" onClick={() => openEditor(kind, item)}>Edit</Button>
      <Button size="sm" variant="ghost" onClick={() => void remove(kind, item)}>Delete</Button>
    </div>
  );

  const taskColumns: Column<Record<string, unknown>>[] = [
    { key: 'title', header: 'Task', render: (row) => <div><strong>{display(row.title, 'Untitled task')}</strong><span className="cell-sub">{display(row.description, '')}</span></div> },
    { key: 'plan', header: 'Plan', render: (row) => display(row.recovery_plan_name || row.recovery_plan, '—') },
    { key: 'priority', header: 'Priority', render: (row) => <Badge tone={toneFor(row.priority)}>{display(row.priority, 'medium')}</Badge> },
    { key: 'owner', header: 'Owner', render: (row) => display(row.assigned_to_name || row.assigned_to, '—') },
    { key: 'progress', header: 'Progress', render: (row) => <div className="plan-progress"><ProgressBar value={progressOf(row.progress)} /><span>{progressOf(row.progress)}%</span></div> },
    { key: 'due', header: 'Due', render: (row) => formatDate(row.due_at) },
    { key: 'status', header: 'Status', render: (row) => <Select value={display(row.status, 'planned')} onChange={(event) => void updateTaskStatus(row, event.target.value)}>{taskStatusChoices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</Select> },
    { key: 'action', header: '', render: (row) => <div className="header-actions">{display(row.status) !== 'completed' && <Button size="sm" variant="ghost" onClick={() => void completeTask(row)}>Complete</Button>}{actions('task', row)}</div> }
  ];

  const exerciseColumns: Column<Record<string, unknown>>[] = [
    { key: 'title', header: 'Exercise', render: (row) => <strong>{display(row.title, 'Recovery exercise')}</strong> },
    { key: 'plan', header: 'Plan', render: (row) => display(row.recovery_plan_name || row.recovery_plan, '—') },
    { key: 'scheduled', header: 'Scheduled', render: (row) => formatDate(row.scheduled_at, true) },
    { key: 'conducted', header: 'Conducted', render: (row) => formatDate(row.conducted_at, true) },
    { key: 'status', header: 'Status', render: (row) => <Badge tone={toneFor(row.status)}>{display(row.status, 'planned')}</Badge> },
    { key: 'report', header: 'Report', render: (row) => display(row.report || row.results, 'No report recorded') },
    { key: 'action', header: '', render: (row) => <div className="header-actions">{display(row.status) !== 'completed' && <Button size="sm" variant="ghost" onClick={() => setExerciseReport({ item: row, results: display(row.results, ''), report: display(row.report, '') })}>Complete</Button>}{actions('exercise', row)}</div> }
  ];

  const reportColumns: Column<Record<string, unknown>>[] = [
    { key: 'title', header: 'Report', render: (row) => <div><strong>{display(row.title, 'After-action report')}</strong><span className="cell-sub">{display(row.summary, '')}</span></div> },
    { key: 'plan', header: 'Plan', render: (row) => display(row.recovery_plan_name || row.recovery_plan, '—') },
    { key: 'prepared', header: 'Prepared by', render: (row) => display(row.prepared_by_name || row.prepared_by, '—') },
    { key: 'published', header: 'Published', render: (row) => row.published_at ? <Badge tone="green">Published</Badge> : <Badge tone="amber">Draft</Badge> },
    { key: 'date', header: 'Created', render: (row) => formatDate(row.created_at) },
    { key: 'action', header: '', render: (row) => <div className="header-actions">{!row.published_at && <Button size="sm" variant="ghost" onClick={() => void publishReport(row)}>Publish</Button>}{actions('report', row)}</div> }
  ];

  const planOptions = () => plans.map((plan, index) => {
    const item = plan as { id?: string | number };
    return <option key={item?.id ?? index} value={item?.id ?? ''}>{display(plan, `Plan ${index + 1}`)}</option>;
  });
  const continuityOptions = () => continuityPlans.map((plan, index) => {
    const item = plan as { id?: string | number };
    return <option key={item?.id ?? index} value={item?.id ?? ''}>{display(plan, `Continuity plan ${index + 1}`)}</option>;
  });
  const exerciseOptions = () => exercises.map((exercise, index) => {
    const item = exercise as Record<string, unknown>;
    return <option key={String(item.id ?? index)} value={String(item.id ?? '')}>{display(item.title, `Exercise ${index + 1}`)}</option>;
  });

  return (
    <div className="page-stack">
      <SectionHeader
        title="Disaster recovery"
        subtitle="Track recovery plans, readiness tasks, exercises and after-action reports."
        actions={<div className="header-actions"><Button size="sm" variant="secondary" onClick={() => openEditor('report')}>+ Report</Button><Button size="sm" variant="secondary" onClick={() => openEditor('exercise')}>+ Exercise</Button><Button size="sm" variant="secondary" onClick={() => openEditor('task')}>+ Task</Button><Button onClick={() => openEditor('plan')}>+ Recovery plan</Button></div>}
      />
      <Notice kind="info">Planning and reporting only. This console does not initiate infrastructure recovery or perform real failover actions.</Notice>
      {error && <ErrorState message={error} onRetry={() => void load()} />}

      <Card className="filter-card">
        <div className="filter-grid filter-grid-two">
          <Field label="Focus on plan"><Select value={selectedPlan} onChange={(event) => setSelectedPlan(event.target.value)}><option value="">All recovery plans</option>{planOptions()}</Select></Field>
          <div className="filter-actions"><Button size="sm" variant="ghost" onClick={() => void load()}>Refresh data</Button></div>
        </div>
      </Card>

      {loading ? <LoadingState /> : (
        <>
          <div className="recovery-grid">
            <Card title="Recovery plans" subtitle="Documented restoration strategies">
              {plans.length ? (
                <div className="plan-list">
                  {plans.map((entry, index) => {
                    const plan = entry as Record<string, unknown>;
                    const metric = recoveryMetrics.find((item) => item.plan === display(plan.title));
                    const completed = tasks.filter((task) => nestedId((task as Record<string, unknown>).recovery_plan) === String(plan.id) && display((task as Record<string, unknown>).status) === 'completed').length;
                    const planTasks = tasks.filter((task) => nestedId((task as Record<string, unknown>).recovery_plan) === String(plan.id)).length;
                    const progress = metric ? progressOf(metric.progress) : planTasks ? Math.round((completed / planTasks) * 100) : 0;
                    return (
                      <div className="plan-row" key={String(plan.id ?? index)}>
                        <div className="plan-row-head"><strong>{display(plan.title, 'Recovery plan')}</strong><Badge tone={toneFor(plan.status)}>{display(plan.status, 'draft')}</Badge></div>
                        <p>{display(plan.description, 'No description provided.')}</p>
                        <div className="plan-meta"><span>{display(plan.owner_name || plan.owner, 'Unassigned owner')}</span><span>{display(plan.continuity_plan_name || plan.continuity_plan, 'No continuity link')}</span></div>
                        <div className="plan-progress"><ProgressBar value={progress} tone={progress >= 80 ? 'green' : 'blue'} /><span>{progress}%</span></div>
                        <small>{metric ? `${display(metric.tasks)}/${display(metric.total)} tasks complete from analytics` : `${completed}/${planTasks} tasks complete locally`} · Last tested {formatDate(plan.last_tested_at)}</small>
                        <div className="header-actions"><Button size="sm" variant="ghost" onClick={() => openEditor('plan', plan)}>Edit</Button><Button size="sm" variant="ghost" onClick={() => void remove('plan', plan)}>Delete</Button></div>
                      </div>
                    );
                  })}
                </div>
              ) : <EmptyState title="No recovery plans" message="Create a plan to begin tracking restoration readiness." />}
            </Card>
            <Card title="Readiness signal" subtitle="Aggregated from plan task completion">
              <div className="readiness-list">
                {recoveryMetrics.length ? recoveryMetrics.map((metric, index) => (
                  <div className="readiness-row" key={`${metric.plan}-${index}`}>
                    <div><strong>{display(metric.plan, 'Plan')}</strong><span>{display(metric.tasks)}/{display(metric.total)} tasks</span></div>
                    <strong>{progressOf(metric.progress)}%</strong>
                    <ProgressBar value={progressOf(metric.progress)} tone="purple" />
                  </div>
                )) : <EmptyState message="No recovery analytics are available yet." />}
              </div>
            </Card>
          </div>

          <Card title="Recovery tasks" subtitle="Steps required to restore services" actions={<Button size="sm" variant="secondary" onClick={() => openEditor('task')}>+ Add task</Button>}>
            <DataTable columns={taskColumns} rows={filteredTasks as Record<string, unknown>[]} empty="No recovery tasks match this plan." keyOf={(row, index) => String(row.id ?? index)} />
          </Card>

          <Card title="Exercises, schedules & reports" subtitle="Planned and completed recovery rehearsals" actions={<Button size="sm" variant="secondary" onClick={() => openEditor('exercise')}>+ Schedule exercise</Button>}>
            <DataTable columns={exerciseColumns} rows={filteredExercises as Record<string, unknown>[]} empty="No recovery exercises have been scheduled." keyOf={(row, index) => String(row.id ?? index)} />
          </Card>

          <Card title="After-action reports" subtitle="Publish findings and recommendations" actions={<Button size="sm" variant="secondary" onClick={() => openEditor('report')}>+ Add report</Button>}>
            <DataTable columns={reportColumns} rows={filteredReports as Record<string, unknown>[]} empty="No recovery reports have been created." keyOf={(row, index) => String(row.id ?? index)} />
          </Card>
        </>
      )}

      <Modal
        open={editor !== null}
        onClose={() => setEditor(null)}
        title={editor ? `${editor.item ? 'Edit' : 'Create'} recovery ${labels[editor.kind]}` : ''}
        footer={<><Button variant="secondary" onClick={() => setEditor(null)}>Cancel</Button><Button form="recovery-form" type="submit" loading={saving}>Save</Button></>}
      >
        <form id="recovery-form" className="form-stack" onSubmit={save}>
          {editor?.kind === 'plan' && (
            <>
              <Field label="Plan title"><Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></Field>
              <Field label="Description"><Textarea rows={4} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
              <div className="form-row"><Field label="Status"><Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{planStatusChoices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</Select></Field><Field label="Owner"><Select value={form.owner} onChange={(event) => setForm({ ...form, owner: event.target.value })}><option value="">Unassigned</option>{users.map((user) => <option key={user.id} value={user.id}>{display(user, user.username)}</option>)}</Select></Field></div>
              <Field label="Linked continuity plan"><Select value={form.continuity_plan} onChange={(event) => setForm({ ...form, continuity_plan: event.target.value })}><option value="">No continuity plan</option>{continuityOptions()}</Select></Field>
            </>
          )}
          {editor?.kind === 'task' && (
            <>
              <Field label="Recovery plan"><Select value={form.recovery_plan} onChange={(event) => setForm({ ...form, recovery_plan: event.target.value })} required><option value="" disabled>Select plan</option>{planOptions()}</Select></Field>
              <Field label="Task title"><Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></Field>
              <Field label="Description"><Textarea rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
              <div className="form-row"><Field label="Priority"><Select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>{taskPriorityChoices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</Select></Field><Field label="Status"><Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{taskStatusChoices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</Select></Field></div>
              <div className="form-row"><Field label="Owner"><Select value={form.assigned_to} onChange={(event) => setForm({ ...form, assigned_to: event.target.value })}><option value="">Unassigned</option>{users.map((user) => <option key={user.id} value={user.id}>{display(user, user.username)}</option>)}</Select></Field><Field label="Due at"><Input type="datetime-local" value={form.due_at} onChange={(event) => setForm({ ...form, due_at: event.target.value })} /></Field></div>
              <div className="form-row"><Field label="Progress %"><Input type="number" min="0" max="100" value={form.progress} onChange={(event) => setForm({ ...form, progress: event.target.value })} /></Field></div>
              <Field label="Notes"><Textarea rows={3} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></Field>
            </>
          )}
          {editor?.kind === 'exercise' && (
            <>
              <Field label="Recovery plan"><Select value={form.recovery_plan} onChange={(event) => setForm({ ...form, recovery_plan: event.target.value })} required><option value="" disabled>Select plan</option>{planOptions()}</Select></Field>
              <Field label="Exercise title"><Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></Field>
              <div className="form-row"><Field label="Scheduled at"><Input type="datetime-local" value={form.scheduled_at} onChange={(event) => setForm({ ...form, scheduled_at: event.target.value })} required /></Field><Field label="Status"><Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{exerciseStatusChoices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</Select></Field></div>
              <Field label="Results"><Textarea rows={3} value={form.results} onChange={(event) => setForm({ ...form, results: event.target.value })} /></Field>
              <Field label="Report"><Textarea rows={4} value={form.report} onChange={(event) => setForm({ ...form, report: event.target.value })} /></Field>
            </>
          )}
          {editor?.kind === 'report' && (
            <>
              <Field label="Recovery plan"><Select value={form.recovery_plan} onChange={(event) => setForm({ ...form, recovery_plan: event.target.value })} required><option value="" disabled>Select plan</option>{planOptions()}</Select></Field>
              <Field label="Linked exercise"><Select value={form.exercise} onChange={(event) => setForm({ ...form, exercise: event.target.value })}><option value="">No linked exercise</option>{exerciseOptions()}</Select></Field>
              <Field label="Report title"><Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></Field>
              <Field label="Summary"><Textarea rows={3} value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} /></Field>
              <Field label="Findings"><Textarea rows={3} value={form.findings} onChange={(event) => setForm({ ...form, findings: event.target.value })} /></Field>
              <Field label="Recommendations"><Textarea rows={3} value={form.recommendations} onChange={(event) => setForm({ ...form, recommendations: event.target.value })} /></Field>
            </>
          )}
        </form>
      </Modal>

      <Modal
        open={exerciseReport !== null}
        onClose={() => setExerciseReport(null)}
        title="Complete recovery exercise"
        footer={<><Button variant="secondary" onClick={() => setExerciseReport(null)}>Cancel</Button><Button form="exercise-completion-form" type="submit" loading={saving}>Complete</Button></>}
      >
        <form id="exercise-completion-form" className="form-stack" onSubmit={completeExercise}>
          <Field label="Results"><Textarea rows={4} value={exerciseReport?.results || ''} onChange={(event) => setExerciseReport((current) => current ? { ...current, results: event.target.value } : current)} /></Field>
          <Field label="Report"><Textarea rows={4} value={exerciseReport?.report || ''} onChange={(event) => setExerciseReport((current) => current ? { ...current, report: event.target.value } : current)} /></Field>
        </form>
      </Modal>
    </div>
  );
}
