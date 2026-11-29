import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiGet, apiPatch, apiPost, type Paginated } from '../lib/api';
import { display, formatDate, rowsOf, toneFor } from '../lib/format';
import type { Incident } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, LoadingState, Modal, SectionHeader, Select, Textarea, type Column } from '../components/UI';

type Kind = 'review' | 'action';

type FormState = { incident: string; review: string; title: string; root_cause: string; impact: string; lessons: string; action_type: string; owner: string; due_date: string; status: string };

const initialForm: FormState = {
  incident: '', review: '', title: '', root_cause: '', impact: '', lessons: '',
  action_type: 'corrective', owner: '', due_date: '', status: 'open'
};

export function Reviews() {
  const toast = useToast();
  const [reviews, setReviews] = useState<unknown[]>([]);
  const [actions, setActions] = useState<unknown[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState<Kind | null>(null);
  const [form, setForm] = useState<FormState>(initialForm);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      apiGet<Paginated<unknown> | unknown[]>('/api/post-incident-reviews/?page_size=100'),
      apiGet<Paginated<unknown> | unknown[]>('/api/corrective-actions/?page_size=100'),
      apiGet<Paginated<Incident> | Incident[]>('/api/incidents/?page_size=100')
    ]);
    if (results[0].status === 'fulfilled') setReviews(rowsOf(results[0].value));
    else setError(results[0].reason instanceof Error ? results[0].reason.message : 'Unable to load reviews');
    if (results[1].status === 'fulfilled') setActions(rowsOf(results[1].value));
    if (results[2].status === 'fulfilled') setIncidents(rowsOf(results[2].value));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openEditor = (kind: Kind) => {
    setForm(initialForm);
    setEditor(kind);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editor) return;
    setSaving(true);
    try {
      if (editor === 'review') {
        await apiPost('/api/post-incident-reviews/', {
          incident: form.incident || undefined,
          title: form.title,
          root_cause: form.root_cause,
          impact: form.impact,
          lessons_learned: form.lessons
        });
      } else {
        await apiPost('/api/corrective-actions/', {
          review: form.review || undefined,
          title: form.title,
          action_type: form.action_type,
          owner: form.owner,
          due_date: form.due_date || undefined,
          status: form.status
        });
      }
      toast.success(`${editor === 'review' ? 'Review' : 'Action'} created.`);
      setEditor(null);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : `Unable to create ${editor}`);
    } finally {
      setSaving(false);
    }
  };

  const updateAction = async (id: unknown, status: string) => {
    try {
      await apiPatch(`/api/corrective-actions/${id}/`, { status });
      setActions((current) => current.map((entry) => {
        const row = entry as Record<string, unknown>;
        return row.id === id ? { ...row, status } : row;
      }));
      toast.success('Action status updated.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to update action');
    }
  };

  const actionColumns: Column<Record<string, unknown>>[] = [
    { key: 'title', header: 'Action', render: (row) => <strong>{display(row.title, 'Improvement action')}</strong> },
    { key: 'type', header: 'Type', render: (row) => <Badge tone={String(row.action_type || '').toLowerCase() === 'preventive' ? 'blue' : 'purple'}>{display(row.action_type, 'corrective')}</Badge> },
    { key: 'review', header: 'Review', render: (row) => display(row.review) },
    { key: 'owner', header: 'Owner', render: (row) => display(row.owner || row.assigned_to) },
    { key: 'due', header: 'Due', render: (row) => formatDate(row.due_date) },
    { key: 'status', header: 'Status', render: (row) => <Select value={display(row.status, 'open')} onChange={(event) => void updateAction(row.id, event.target.value)}>{['open', 'in_progress', 'completed', 'verified', 'overdue'].map((status) => <option key={status} value={status}>{status}</option>)}</Select> }
  ];

  return (
    <div className="page-stack">
      <SectionHeader
        title="Post-incident analysis"
        subtitle="Capture root cause, impact, lessons and tracked improvements."
        actions={<div className="header-actions"><Button size="sm" variant="secondary" onClick={() => openEditor('action')}>+ Action</Button><Button onClick={() => openEditor('review')}>+ New review</Button></div>}
      />
      {error && <ErrorState message={error} onRetry={() => void load()} />}
      {loading ? <LoadingState /> : (
        <>
          <div className="review-summary">
            <Card className="mini-card"><span className="mini-label">Completed reviews</span><strong>{reviews.length}</strong></Card>
            <Card className="mini-card"><span className="mini-label">Improvement actions</span><strong>{actions.length}</strong></Card>
            <Card className="mini-card"><span className="mini-label">Actions verified</span><strong>{actions.filter((entry) => String((entry as Record<string, unknown>).status).toLowerCase() === 'verified').length}</strong></Card>
          </div>
          <div className="review-grid">
            {reviews.length ? reviews.map((entry, index) => {
              const review = entry as Record<string, unknown>;
              return (
                <Card key={String(review.id ?? index)} title={display(review.title || review.incident, 'Post-incident review')} subtitle={formatDate(review.created_at)}>
                  <div className="review-sections">
                    <div><span>Root cause</span><p>{display(review.root_cause, 'Not recorded yet')}</p></div>
                    <div><span>Impact</span><p>{display(review.impact, 'Not recorded yet')}</p></div>
                    <div><span>Lessons learned</span><p>{display(review.lessons_learned || review.lessons, 'Not recorded yet')}</p></div>
                  </div>
                  <div className="review-foot"><Badge tone={toneFor(review.status)}>{display(review.status, 'draft')}</Badge><span>{display(review.incident, 'Incident')}</span></div>
                </Card>
              );
            }) : <Card><EmptyState title="No reviews yet" message="Create a review after an incident is resolved to capture learning." /></Card>}
          </div>
          <Card title="Corrective & preventive actions" subtitle="Track every improvement to closure">
            <DataTable columns={actionColumns} rows={actions as Record<string, unknown>[]} empty="No improvement actions have been recorded." keyOf={(row, index) => String(row.id ?? index)} />
          </Card>
        </>
      )}

      <Modal
        open={editor !== null}
        onClose={() => setEditor(null)}
        title={editor === 'review' ? 'Create post-incident review' : 'Create improvement action'}
        footer={<><Button variant="secondary" onClick={() => setEditor(null)}>Cancel</Button><Button form="review-form" type="submit" loading={saving}>Create</Button></>}
      >
        <form id="review-form" className="form-stack" onSubmit={save}>
          {editor === 'review' ? (
            <>
              <Field label="Incident"><Select value={form.incident} onChange={(event) => setForm({ ...form, incident: event.target.value })}><option value="">Select incident</option>{incidents.map((incident) => <option key={incident.id} value={incident.id}>{display(incident.title, `Incident #${incident.id}`)}</option>)}</Select></Field>
              <Field label="Review title"><Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></Field>
              <Field label="Root cause"><Textarea rows={3} value={form.root_cause} onChange={(event) => setForm({ ...form, root_cause: event.target.value })} /></Field>
              <Field label="Impact"><Textarea rows={3} value={form.impact} onChange={(event) => setForm({ ...form, impact: event.target.value })} /></Field>
              <Field label="Lessons learned"><Textarea rows={3} value={form.lessons} onChange={(event) => setForm({ ...form, lessons: event.target.value })} /></Field>
            </>
          ) : (
            <>
              <Field label="Review"><Select value={form.review} onChange={(event) => setForm({ ...form, review: event.target.value })}><option value="">No linked review</option>{reviews.map((entry, index) => { const review = entry as Record<string, unknown>; const value = review as { id?: string | number }; return <option key={value.id ?? index} value={value.id ?? ''}>{display(review.title || review.incident, `Review ${index + 1}`)}</option>; })}</Select></Field>
              <Field label="Action title"><Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></Field>
              <div className="form-row"><Field label="Type"><Select value={form.action_type} onChange={(event) => setForm({ ...form, action_type: event.target.value })}>{['corrective', 'preventive'].map((type) => <option key={type} value={type}>{type}</option>)}</Select></Field><Field label="Status"><Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{['open', 'in_progress', 'completed', 'verified', 'overdue'].map((status) => <option key={status} value={status}>{status}</option>)}</Select></Field></div>
              <div className="form-row"><Field label="Owner"><Input value={form.owner} onChange={(event) => setForm({ ...form, owner: event.target.value })} /></Field><Field label="Due date"><Input type="date" value={form.due_date} onChange={(event) => setForm({ ...form, due_date: event.target.value })} /></Field></div>
            </>
          )}
        </form>
      </Modal>
    </div>
  );
}
