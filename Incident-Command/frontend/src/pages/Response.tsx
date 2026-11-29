import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiGet, apiPatch, apiPost, type Paginated } from '../lib/api';
import { asItems, display, formatDate, localToIso, rowsOf, toneFor } from '../lib/format';
import type { Incident, User } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, LoadingState, Modal, SectionHeader, Select, Textarea, type Column } from '../components/UI';

type TaskForm = { incident: string; title: string; description: string; priority: string; status: string; assigned_to: string; due_at: string };
type ChecklistForm = { incident: string; title: string; items: string };

const initialTask: TaskForm = { incident: '', title: '', description: '', priority: 'medium', status: 'pending', assigned_to: '', due_at: '' };
const initialChecklist: ChecklistForm = { incident: '', title: '', items: '' };

export function Response() {
  const toast = useToast();
  const [tasks, setTasks] = useState<unknown[]>([]);
  const [checklists, setChecklists] = useState<unknown[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [filters, setFilters] = useState({ status: '', priority: '', incident: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [taskModal, setTaskModal] = useState(false);
  const [checklistModal, setChecklistModal] = useState(false);
  const [taskForm, setTaskForm] = useState<TaskForm>(initialTask);
  const [checklistForm, setChecklistForm] = useState<ChecklistForm>(initialChecklist);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      apiGet<Paginated<unknown> | unknown[]>('/api/response-tasks/?page_size=100'),
      apiGet<Paginated<unknown> | unknown[]>('/api/response-checklists/?page_size=100'),
      apiGet<Paginated<Incident> | Incident[]>('/api/incidents/?page_size=100'),
      apiGet<Paginated<User> | User[]>('/api/auth/users/?page_size=100')
    ]);
    if (results[0].status === 'fulfilled') setTasks(rowsOf(results[0].value));
    else setError(results[0].reason instanceof Error ? results[0].reason.message : 'Unable to load response tasks');
    if (results[1].status === 'fulfilled') setChecklists(rowsOf(results[1].value));
    if (results[2].status === 'fulfilled') setIncidents(rowsOf(results[2].value));
    if (results[3].status === 'fulfilled') setUsers(rowsOf(results[3].value));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredTasks = tasks.filter((entry) => {
    const task = entry as Record<string, unknown>;
    return (!filters.status || String(task.status || '') === filters.status)
      && (!filters.priority || String(task.priority || '') === filters.priority)
      && (!filters.incident || String(task.incident || '') === filters.incident);
  });

  const createTask = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/api/response-tasks/', {
        incident: taskForm.incident || undefined,
        title: taskForm.title,
        description: taskForm.description,
        priority: taskForm.priority,
        status: taskForm.status,
        assigned_to: taskForm.assigned_to || undefined,
        due_at: localToIso(taskForm.due_at)
      });
      toast.success('Response task created.');
      setTaskModal(false);
      setTaskForm(initialTask);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to create task');
    } finally {
      setSaving(false);
    }
  };

  const updateTask = async (id: unknown, status: string) => {
    try {
      await apiPatch(`/api/response-tasks/${id}/`, { status });
      setTasks((current) => current.map((entry) => {
        const task = entry as Record<string, unknown>;
        return task.id === id ? { ...task, status } : task;
      }));
      toast.success('Task status updated.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to update task');
    }
  };

  const createChecklist = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/api/response-checklists/', {
        incident: checklistForm.incident || undefined,
        title: checklistForm.title,
        items: checklistForm.items.split('\n').map((line) => line.trim()).filter(Boolean).map((text) => ({ text, done: false }))
      });
      toast.success('Checklist created.');
      setChecklistModal(false);
      setChecklistForm(initialChecklist);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to create checklist');
    } finally {
      setSaving(false);
    }
  };

  const toggleItem = async (checklist: Record<string, unknown>, index: number) => {
    const items = asItems(checklist.items).map((item, itemIndex) => itemIndex === index ? { ...item, done: !item.done } : item);
    const isDone = items.length > 0 && items.every((item) => item.done);
    try {
      await apiPatch(`/api/response-checklists/${checklist.id}/`, { items, is_done: isDone });
      setChecklists((current) => current.map((entry) => {
        const row = entry as Record<string, unknown>;
        return row.id === checklist.id ? { ...row, items, is_done: isDone } : row;
      }));
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to update checklist');
    }
  };

  const taskColumns: Column<Record<string, unknown>>[] = [
    { key: 'title', header: 'Task', render: (row) => <div><strong>{display(row.title, 'Untitled task')}</strong><span className="cell-sub">{display(row.description, '')}</span></div> },
    { key: 'incident', header: 'Incident', render: (row) => display(row.incident) },
    { key: 'priority', header: 'Priority', render: (row) => <Badge tone={toneFor(row.priority)}>{display(row.priority, 'Medium')}</Badge> },
    { key: 'assigned', header: 'Owner', render: (row) => display(row.assigned_to) },
    { key: 'due', header: 'Due', render: (row) => formatDate(row.due_at) },
    { key: 'status', header: 'Status', render: (row) => (
      <Select value={display(row.status, 'pending')} onChange={(event) => void updateTask(row.id, event.target.value)}>
        {['pending', 'in_progress', 'blocked', 'completed'].map((status) => <option key={status} value={status}>{status}</option>)}
      </Select>
    ) }
  ];

  return (
    <div className="page-stack">
      <SectionHeader
        title="Response workflow"
        subtitle="Coordinate priority actions, ownership and incident checklists."
        actions={<div className="header-actions"><Button size="sm" variant="secondary" onClick={() => setChecklistModal(true)}>+ Checklist</Button><Button onClick={() => setTaskModal(true)}>+ New task</Button></div>}
      />

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      <Card className="filter-card">
        <div className="filter-grid filter-grid-three">
          <Field label="Status"><Select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">All statuses</option>{['pending', 'in_progress', 'blocked', 'completed'].map((status) => <option key={status} value={status}>{status}</option>)}</Select></Field>
          <Field label="Priority"><Select value={filters.priority} onChange={(event) => setFilters({ ...filters, priority: event.target.value })}><option value="">All priorities</option>{['low', 'medium', 'high', 'critical'].map((priority) => <option key={priority} value={priority}>{priority}</option>)}</Select></Field>
          <Field label="Incident"><Select value={filters.incident} onChange={(event) => setFilters({ ...filters, incident: event.target.value })}><option value="">All incidents</option>{incidents.map((incident) => <option key={incident.id} value={incident.id}>{display(incident.title, `Incident #${incident.id}`)}</option>)}</Select></Field>
        </div>
      </Card>

      <Card title="Response tasks" subtitle={`${filteredTasks.length} task${filteredTasks.length === 1 ? '' : 's'} in view`}>
        {loading ? <LoadingState /> : <DataTable columns={taskColumns} rows={filteredTasks as Record<string, unknown>[]} empty="No response tasks match the current view." keyOf={(row, index) => String(row.id ?? index)} />}
      </Card>

      <Card title="Checklists" subtitle="Operational steps tied to active incidents">
        {checklists.length ? (
          <div className="checklist-grid">
            {checklists.map((entry, index) => {
              const checklist = entry as Record<string, unknown>;
              const items = asItems(checklist.items);
              const done = items.filter((item) => item.done).length;
              return (
                <div className="checklist-card" key={String(checklist.id ?? index)}>
                  <div className="checklist-head"><strong>{display(checklist.title, 'Checklist')}</strong><Badge tone={done === items.length && items.length ? 'green' : 'blue'}>{done}/{items.length}</Badge></div>
                  <span className="cell-sub">{display(checklist.incident, 'General')}</span>
                  {items.length ? (
                    <div className="checklist-items">
                      {items.map((item, itemIndex) => (
                        <label className="check-row" key={`${item.text}-${itemIndex}`}>
                          <input type="checkbox" checked={item.done} onChange={() => void toggleItem(checklist, itemIndex)} />
                          <span className={item.done ? 'item-done' : ''}>{item.text}</span>
                        </label>
                      ))}
                    </div>
                  ) : <EmptyState message="This checklist has no items." />}
                </div>
              );
            })}
          </div>
        ) : <EmptyState title="No checklists" message="Create a checklist to standardize the response process." />}
      </Card>

      <Modal
        open={taskModal}
        onClose={() => setTaskModal(false)}
        title="Create response task"
        footer={<><Button variant="secondary" onClick={() => setTaskModal(false)}>Cancel</Button><Button form="task-form" type="submit" loading={saving}>Create task</Button></>}
      >
        <form id="task-form" className="form-stack" onSubmit={createTask}>
          <Field label="Title"><Input value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} required /></Field>
          <Field label="Description"><Textarea rows={3} value={taskForm.description} onChange={(event) => setTaskForm({ ...taskForm, description: event.target.value })} /></Field>
          <div className="form-row">
            <Field label="Incident"><Select value={taskForm.incident} onChange={(event) => setTaskForm({ ...taskForm, incident: event.target.value })}><option value="">No incident</option>{incidents.map((incident) => <option key={incident.id} value={incident.id}>{display(incident.title, `Incident #${incident.id}`)}</option>)}</Select></Field>
            <Field label="Assigned to"><Select value={taskForm.assigned_to} onChange={(event) => setTaskForm({ ...taskForm, assigned_to: event.target.value })}><option value="">Unassigned</option>{users.map((user) => <option key={user.id} value={user.id}>{display(user, user.username)}</option>)}</Select></Field>
          </div>
          <div className="form-row">
            <Field label="Priority"><Select value={taskForm.priority} onChange={(event) => setTaskForm({ ...taskForm, priority: event.target.value })}>{['low', 'medium', 'high', 'critical'].map((item) => <option key={item} value={item}>{item}</option>)}</Select></Field>
            <Field label="Status"><Select value={taskForm.status} onChange={(event) => setTaskForm({ ...taskForm, status: event.target.value })}>{['pending', 'in_progress', 'blocked', 'completed'].map((item) => <option key={item} value={item}>{item}</option>)}</Select></Field>
          </div>
          <Field label="Due at"><Input type="datetime-local" value={taskForm.due_at} onChange={(event) => setTaskForm({ ...taskForm, due_at: event.target.value })} /></Field>
        </form>
      </Modal>

      <Modal
        open={checklistModal}
        onClose={() => setChecklistModal(false)}
        title="Create checklist"
        footer={<><Button variant="secondary" onClick={() => setChecklistModal(false)}>Cancel</Button><Button form="checklist-form" type="submit" loading={saving}>Create checklist</Button></>}
      >
        <form id="checklist-form" className="form-stack" onSubmit={createChecklist}>
          <Field label="Title"><Input value={checklistForm.title} onChange={(event) => setChecklistForm({ ...checklistForm, title: event.target.value })} required /></Field>
          <Field label="Incident"><Select value={checklistForm.incident} onChange={(event) => setChecklistForm({ ...checklistForm, incident: event.target.value })}><option value="">General checklist</option>{incidents.map((incident) => <option key={incident.id} value={incident.id}>{display(incident.title, `Incident #${incident.id}`)}</option>)}</Select></Field>
          <Field label="Items" hint="One item per line"><Textarea rows={6} value={checklistForm.items} onChange={(event) => setChecklistForm({ ...checklistForm, items: event.target.value })} placeholder={'Verify impact\nNotify stakeholders\nActivate recovery plan'} /></Field>
        </form>
      </Modal>
    </div>
  );
}
