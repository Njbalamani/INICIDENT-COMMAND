import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiDelete, apiDownload, apiGet, apiPatch, apiPost, type Paginated } from '../lib/api';
import { display, formatDate, initials, rowsOf, toneFor } from '../lib/format';
import { useLiveEvents } from '../lib/socket';
import type { Incident, User } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { Avatar, Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, KeyValue, LoadingState, Modal, Notice, SectionHeader, Select, Textarea, type Column } from '../components/UI';

type ActionKind = 'acknowledge' | 'escalate' | 'resolve' | 'close';

type ActionForm = { note: string; reason: string; to_level: string; resolution: string; approval: boolean };
type Choice = { value: string; label: string };

const initialAction: ActionForm = { note: '', reason: '', to_level: '2', resolution: '', approval: false };

export function IncidentDetails() {
  const { id } = useParams();
  const toast = useToast();
  const { events, connected } = useLiveEvents(id);
  const [incident, setIncident] = useState<Incident | null>(null);
  const [timeline, setTimeline] = useState<unknown[]>([]);
  const [comments, setComments] = useState<unknown[]>([]);
  const [evidence, setEvidence] = useState<unknown[]>([]);
  const [assignments, setAssignments] = useState<unknown[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [action, setAction] = useState<ActionKind | null>(null);
  const [actionForm, setActionForm] = useState<ActionForm>(initialAction);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [comment, setComment] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidenceDescription, setEvidenceDescription] = useState('');
  const [assignment, setAssignment] = useState({ user_id: '', role: 'responder' });
  const [assignmentRoles, setAssignmentRoles] = useState<Choice[]>([]);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const [incidentResult, timelineResult, commentResult, evidenceResult, assignmentResult, userResult] = await Promise.allSettled([
      apiGet<Incident>(`/api/incidents/${id}/`),
      apiGet<Paginated<unknown> | unknown[]>(`/api/incident-timeline/?incident=${id}`),
      apiGet<Paginated<unknown> | unknown[]>(`/api/incident-comments/?incident=${id}`),
      apiGet<Paginated<unknown> | unknown[]>(`/api/incident-evidence/?incident=${id}`),
      apiGet<Paginated<unknown> | unknown[]>(`/api/incident-assignments/?incident=${id}`),
      apiGet<Paginated<User> | User[]>('/api/auth/users/?page_size=100')
    ]);
    if (incidentResult.status === 'fulfilled') setIncident(incidentResult.value);
    else setError(incidentResult.reason instanceof Error ? incidentResult.reason.message : 'Incident not available');
    if (timelineResult.status === 'fulfilled') setTimeline(rowsOf(timelineResult.value));
    if (commentResult.status === 'fulfilled') setComments(rowsOf(commentResult.value));
    if (evidenceResult.status === 'fulfilled') setEvidence(rowsOf(evidenceResult.value));
    if (assignmentResult.status === 'fulfilled') setAssignments(rowsOf(assignmentResult.value));
    if (userResult.status === 'fulfilled') setUsers(rowsOf(userResult.value));
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void apiGet<{ assignment_roles: Choice[] }>('/api/incident-options/')
      .then((options) => setAssignmentRoles(options.assignment_roles || []))
      .catch(() => setAssignmentRoles([]));
  }, []);

  const runAction = async () => {
    if (!action || !id) return;
    setBusy(true);
    const bodies: Record<ActionKind, unknown> = {
      acknowledge: { note: actionForm.note },
      escalate: { reason: actionForm.reason, to_level: actionForm.to_level },
      resolve: { resolution: actionForm.resolution },
      close: { approval: actionForm.approval }
    };
    try {
      await apiPost(`/api/incidents/${id}/${action}/`, bodies[action]);
      toast.success(`Incident ${action}d successfully.`);
      setAction(null);
      setActionForm(initialAction);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : `Unable to ${action} incident`);
    } finally {
      setBusy(false);
    }
  };

  const addNote = async (event: FormEvent) => {
    event.preventDefault();
    if (!id || !note.trim()) return;
    try {
      await apiPost('/api/incident-timeline/', { incident: id, event_type: 'note', description: note });
      setNote('');
      toast.success('Timeline note added.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to add timeline note');
    }
  };

  const addComment = async (event: FormEvent) => {
    event.preventDefault();
    if (!id || !comment.trim()) return;
    try {
      await apiPost('/api/incident-comments/', { incident: id, body: comment });
      setComment('');
      toast.success('Comment added to the incident.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to add comment');
    }
  };

  const downloadEvidence = async (item: Record<string, unknown>) => {
    const path = display(item.download_url, '');
    if (!path) return;
    try {
      await apiDownload(path, display(item.file_name, 'evidence'));
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to download evidence');
    }
  };

  const deleteEvidence = async (itemId: unknown) => {
    try {
      await apiDelete(`/api/incident-evidence/${itemId}/`);
      toast.success('Evidence removed.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to remove evidence');
    }
  };

  const uploadEvidence = async (event: FormEvent) => {
    event.preventDefault();
    if (!id || !evidenceFile) return;
    const body = new FormData();
    body.append('incident', String(id));
    body.append('file', evidenceFile);
    if (evidenceDescription) body.append('description', evidenceDescription);
    try {
      await apiPost('/api/incident-evidence/', body);
      setEvidenceFile(null);
      setEvidenceDescription('');
      toast.success('Evidence uploaded.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to upload evidence');
    }
  };

  const createAssignment = async (event: FormEvent) => {
    event.preventDefault();
    if (!id || !assignment.user_id) return;
    try {
      await apiPost(`/api/incidents/${id}/assign/`, { user_id: assignment.user_id, role: assignment.role });
      setAssignment({ user_id: '', role: 'responder' });
      toast.success('Responder assigned.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to assign responder');
    }
  };

  const updateAssignment = async (assignmentId: unknown, status: string) => {
    try {
      await apiPatch(`/api/incident-assignments/${assignmentId}/`, { status });
      toast.success('Assignment status updated.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to update assignment');
    }
  };

  const removeAssignment = async (assignmentId: unknown) => {
    try {
      await apiDelete(`/api/incident-assignments/${assignmentId}/`);
      toast.success('Assignment removed.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to remove assignment');
    }
  };

  const assignmentColumns: Column<Record<string, unknown>>[] = [
    { key: 'user', header: 'Responder', render: (row) => <div className="person-cell"><Avatar name={initials(display(row.user_name || row.user || row.user_id || row.assignee, '?'))} /><span>{display(row.user_name || row.user || row.user_id || row.assignee)}</span></div> },
    { key: 'role', header: 'Role', render: (row) => <Badge tone={toneFor(row.role)}>{display(row.role_label || row.role, 'Responder')}</Badge> },
    { key: 'status', header: 'Status', render: (row) => <Select value={display(row.status, 'assigned')} onChange={(event) => void updateAssignment(row.id, event.target.value)}>{['assigned', 'accepted', 'declined', 'completed'].map((status) => <option key={status} value={status}>{status}</option>)}</Select> },
    { key: 'assigned', header: 'Assigned', render: (row) => formatDate(row.assigned_at || row.created_at) },
    { key: 'actions', header: '', render: (row) => <Button size="sm" variant="ghost" onClick={() => void removeAssignment(row.id)}>Remove</Button> }
  ];

  return (
    <div className="page-stack">
      <div className="detail-heading">
        <Link className="back-link" to="/incidents">← All incidents</Link>
        <SectionHeader
          title={incident ? display(incident.title, 'Incident details') : 'Incident details'}
          subtitle={incident ? `${display(incident.incident_number || incident.code, `Reference #${incident.id}`)} · reported ${formatDate(incident.created_at || incident.created, true)}` : 'Loading incident record'}
          actions={<div className="header-actions"><Badge tone={connected ? 'green' : 'neutral'}>{connected ? 'Live' : 'Offline'}</Badge><Button size="sm" variant="secondary" onClick={() => void load()}>Refresh</Button></div>}
        />
      </div>

      {error && <ErrorState message={error} onRetry={() => void load()} />}
      {loading && !incident ? <LoadingState message="Loading incident record…" /> : incident && (
        <>
          <div className="detail-hero">
            <div className="detail-hero-main">
              <div className="badge-row"><Badge tone={toneFor(incident.status)}>{display(incident.status, 'Open')}</Badge><Badge tone={toneFor(incident.severity)}>{display(incident.severity, 'Unspecified severity')}</Badge><Badge tone="blue">{display(incident.category, 'Uncategorized')}</Badge></div>
              <h2>{display(incident.description, 'No description was provided for this incident.')}</h2>
            </div>
            <div className="action-rail">
              <Button size="sm" variant="secondary" onClick={() => { setAction('acknowledge'); setActionForm(initialAction); }}>Acknowledge</Button>
              <Button size="sm" variant="secondary" onClick={() => { setAction('escalate'); setActionForm(initialAction); }}>Escalate</Button>
              <Button size="sm" variant="secondary" onClick={() => { setAction('resolve'); setActionForm(initialAction); }}>Resolve</Button>
              <Button size="sm" variant="danger" onClick={() => { setAction('close'); setActionForm(initialAction); }}>Close</Button>
            </div>
          </div>

          <div className="detail-grid">
            <Card title="Incident profile">
              <div className="key-value-grid">
                <KeyValue label="Department" value={display(incident.department)} />
                <KeyValue label="Reported by" value={display(incident.reported_by || incident.created_by)} />
                <KeyValue label="Commander" value={display(incident.commander || incident.incident_commander)} />
                <KeyValue label="Location" value={display(incident.location)} />
                <KeyValue label="Updated" value={formatDate(incident.updated_at, true)} />
                <KeyValue label="Resolved" value={formatDate(incident.resolved_at, true)} />
              </div>
            </Card>
            <Card title="Live incident events" subtitle={`WebSocket stream${connected ? ' connected' : ' reconnecting'}`}>
              {events.length ? <div className="event-list compact">{events.slice(0, 6).map((event, index) => <div className="event-item" key={`${event.type || 'event'}-${index}`}><Badge tone={toneFor(event.type)}>{display(event.type, 'Event')}</Badge><p>{display(event.message, 'Incident state updated')}</p></div>)}</div> : <EmptyState title="No live events" message="Actions on this incident will stream here in real time." />}
            </Card>
          </div>

          <div className="detail-grid detail-grid-equal">
            <Card title="Timeline" subtitle="Chronological record of incident activity">
              <form className="inline-form" onSubmit={addNote}>
                <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add a timeline note" />
                <Button size="sm" type="submit" disabled={!note.trim()}>Add</Button>
              </form>
              {timeline.length ? (
                <div className="timeline">
                  {timeline.map((entry, index) => {
                    const item = entry as Record<string, unknown>;
                    return (
                      <div className="timeline-item" key={String(item.id ?? index)}>
                        <span className="timeline-dot" />
                        <div>
                          <div className="timeline-meta"><Badge tone={toneFor(item.event_type || item.action)}>{display(item.event_type || item.action, 'Update')}</Badge><span>{formatDate(item.created_at || item.timestamp, true)}</span></div>
                          <p>{display(item.description || item.note || item.message, 'Event recorded')}</p>
                          <small>{display(item.actor || item.user)}</small>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : <EmptyState title="No timeline entries" message="Notes and status transitions will appear here." />}
            </Card>
            <Card title="Evidence" subtitle="Files attached to this incident">
              <form className="inline-form evidence-form" onSubmit={uploadEvidence}>
                <Input type="file" onChange={(event) => setEvidenceFile(event.target.files?.[0] || null)} />
                <Input value={evidenceDescription} onChange={(event) => setEvidenceDescription(event.target.value)} placeholder="Description" />
                <Button size="sm" type="submit" disabled={!evidenceFile}>Upload</Button>
              </form>
              {evidence.length ? (
                <div className="evidence-list">
                  {evidence.map((entry, index) => {
                    const item = entry as Record<string, unknown>;
                    const size = Number(item.size_bytes || 0);
                    return (
                      <div className="evidence-item" key={String(item.id ?? index)}>
                        <div>
                          <strong>{display(item.file_name || item.title || item.description, 'Evidence file')}</strong>
                          <span>{display(item.description, '')} {size ? `· ${Math.max(1, Math.round(size / 1024))} KB` : ''} {display(item.uploaded_by_name || item.uploaded_by, '')}</span>
                          <span>{formatDate(item.created_at || item.uploaded_at)}</span>
                        </div>
                        <div className="header-actions">
                          {display(item.download_url, '') && <Button size="sm" variant="ghost" onClick={() => void downloadEvidence(item)}>Download</Button>}
                          <Button size="sm" variant="ghost" onClick={() => void deleteEvidence(item.id)}>Delete</Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : <EmptyState title="No evidence yet" message="Upload files to preserve supporting records." />}
            </Card>
          </div>

          <Card title="Team discussion" subtitle="Working notes shared with the response team">
            <form className="inline-form" onSubmit={addComment}>
              <Input value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Add a response comment" />
              <Button size="sm" type="submit" disabled={!comment.trim()}>Post</Button>
            </form>
            {comments.length ? (
              <div className="comment-thread">
                {comments.map((entry, index) => {
                  const item = entry as Record<string, unknown>;
                  return (
                    <div className="comment-item" key={String(item.id ?? index)}>
                      <Avatar name={initials(display(item.author_name || item.author, 'U'))} />
                      <div>
                        <div className="comment-meta"><strong>{display(item.author_name || item.author, 'Team member')}</strong><span>{formatDate(item.created_at || item.updated_at, true)}{item.edited_at ? ' · edited' : ''}</span></div>
                        <p>{display(item.body, 'Comment')}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : <EmptyState title="No comments yet" message="Use the discussion thread to coordinate response decisions." />}
          </Card>

          <Card title="Assignments" subtitle="Responders accountable for this incident">
            <form className="inline-form" onSubmit={createAssignment}>
              <Select value={assignment.user_id} onChange={(event) => setAssignment({ ...assignment, user_id: event.target.value })}>
                <option value="">Select responder</option>
                {users.map((user) => <option key={user.id} value={user.id}>{display(user, user.username)}</option>)}
              </Select>
              <Select value={assignment.role} onChange={(event) => setAssignment({ ...assignment, role: event.target.value })}>
                <option value="" disabled>Select role</option>
                {assignmentRoles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
              </Select>
              <Button size="sm" type="submit" disabled={!assignment.user_id}>Assign</Button>
            </form>
            <DataTable columns={assignmentColumns} rows={assignments as Record<string, unknown>[]} empty="No responders have been assigned." keyOf={(row, index) => String(row.id ?? index)} />
          </Card>
        </>
      )}

      <Modal
        open={action !== null}
        onClose={() => setAction(null)}
        title={action ? `${action[0].toUpperCase()}${action.slice(1)} incident` : ''}
        subtitle="This action is recorded against the incident timeline."
        footer={<><Button variant="secondary" onClick={() => setAction(null)}>Cancel</Button><Button onClick={() => void runAction()} loading={busy} variant={action === 'close' ? 'danger' : 'primary'}>Confirm</Button></>}
      >
        <div className="form-stack">
          {action === 'acknowledge' && <Field label="Acknowledgement note"><Textarea rows={3} value={actionForm.note} onChange={(event) => setActionForm({ ...actionForm, note: event.target.value })} /></Field>}
          {action === 'escalate' && <><Field label="Reason"><Textarea rows={3} value={actionForm.reason} onChange={(event) => setActionForm({ ...actionForm, reason: event.target.value })} required /></Field><Field label="Escalate to level"><Input value={actionForm.to_level} onChange={(event) => setActionForm({ ...actionForm, to_level: event.target.value })} required /></Field></>}
          {action === 'resolve' && <Field label="Resolution"><Textarea rows={4} value={actionForm.resolution} onChange={(event) => setActionForm({ ...actionForm, resolution: event.target.value })} required /></Field>}
          {action === 'close' && <Notice kind="warning">Closure requires approval. Confirm only after the incident review is complete.</Notice>}
          {action === 'close' && <label className="check-row"><input type="checkbox" checked={actionForm.approval} onChange={(event) => setActionForm({ ...actionForm, approval: event.target.checked })} /> I confirm closure approval</label>}
        </div>
      </Modal>
    </div>
  );
}
