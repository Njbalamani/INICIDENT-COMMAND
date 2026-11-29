import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDelete, apiGet, apiPatch, apiPost, type Paginated } from '../lib/api';
import { display, formatDate, rowsOf, toneFor } from '../lib/format';
import { useToast } from '../context/ToastContext';
import type { Incident } from '../lib/types';
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, LoadingState, Modal, Notice, SectionHeader, Select, Textarea, type Column } from '../components/UI';

type CommunicationForm = { template: string; incident: string; subject: string; body: string; channel: string; audience: string };
type TemplateForm = { name: string; subject: string; body: string; channel: string; audience: string };

const initialForm: CommunicationForm = { template: '', incident: '', subject: '', body: '', channel: 'in_app', audience: 'all' };
const initialTemplate: TemplateForm = { name: '', subject: '', body: '', channel: 'in_app', audience: 'all' };
const channels = [{ value: 'in_app', label: 'In-App' }, { value: 'email', label: 'Email' }];
const audiences = [
  { value: 'all', label: 'All users' },
  { value: 'response_team', label: 'Response team' },
  { value: 'department', label: 'Incident department' },
  { value: 'incident_team', label: 'Assigned incident team' }
];

export function Communications() {
  const toast = useToast();
  const [communications, setCommunications] = useState<unknown[]>([]);
  const [templates, setTemplates] = useState<unknown[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [notifications, setNotifications] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [form, setForm] = useState<CommunicationForm>(initialForm);
  const [templateForm, setTemplateForm] = useState<TemplateForm>(initialTemplate);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      apiGet<Paginated<unknown> | unknown[]>('/api/communications/?page_size=50'),
      apiGet<Paginated<unknown> | unknown[]>('/api/notifications/?page_size=50'),
      apiGet<Paginated<unknown> | unknown[]>('/api/communication-templates/?page_size=50'),
      apiGet<Paginated<Incident> | Incident[]>('/api/incidents/?page_size=100')
    ]);
    if (results[0].status === 'fulfilled') setCommunications(rowsOf(results[0].value));
    else setError(results[0].reason instanceof Error ? results[0].reason.message : 'Unable to load communications');
    if (results[1].status === 'fulfilled') setNotifications(rowsOf(results[1].value));
    if (results[2].status === 'fulfilled') setTemplates(rowsOf(results[2].value));
    if (results[3].status === 'fulfilled') setIncidents(rowsOf(results[3].value));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const created = await apiPost<{ id: number | string }>('/api/communications/', {
        incident: form.incident || undefined,
        subject: form.subject,
        body: form.body,
        channel: form.channel,
        audience: form.audience
      });
      const result = await apiPost<{ sent: number }>(`/api/communications/${created.id}/send/`, {});
      toast.success(`Communication delivered to ${result.sent} recipient${result.sent === 1 ? '' : 's'}.`);
      setModalOpen(false);
      setForm(initialForm);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to send communication');
    } finally {
      setSaving(false);
    }
  };

  const applyTemplate = (templateId: string) => {
    const template = templates.find((entry) => String((entry as Record<string, unknown>).id) === templateId) as Record<string, unknown> | undefined;
    if (!template) {
      setForm((current) => ({ ...current, template: '' }));
      return;
    }
    setForm({
      template: templateId,
      incident: form.incident,
      subject: display(template.subject),
      body: display(template.body),
      channel: display(template.channel, 'in_app'),
      audience: display(template.audience, 'all')
    });
  };

  const saveTemplate = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/api/communication-templates/', templateForm);
      toast.success('Message template saved.');
      setTemplateOpen(false);
      setTemplateForm(initialTemplate);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to save template');
    } finally {
      setSaving(false);
    }
  };

  const removeTemplate = async (id: unknown) => {
    try {
      await apiDelete(`/api/communication-templates/${id}/`);
      toast.success('Template removed.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to remove template');
    }
  };

  const markRead = async (id: unknown) => {
    try {
      await apiPatch(`/api/notifications/${id}/`, { is_read: true });
      setNotifications((current) => current.map((entry) => {
        const item = entry as Record<string, unknown>;
        return item.id === id ? { ...item, is_read: true } : item;
      }));
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to update notification');
    }
  };

  const markAll = async () => {
    try {
      await apiPost('/api/notifications/mark-all-read/', {});
      setNotifications((current) => current.map((entry) => ({ ...(entry as Record<string, unknown>), is_read: true })));
      toast.success('All notifications marked as read.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to mark all as read');
    }
  };

  const unread = notifications.filter((entry) => !(entry as { is_read?: boolean }).is_read);

  const columns: Column<Record<string, unknown>>[] = [
    { key: 'title', header: 'Announcement', render: (row) => <div><strong>{display(row.subject || row.title, 'Communication')}</strong><span className="cell-sub">{display(row.body || row.message, '')}</span></div> },
    { key: 'incident', header: 'Incident', render: (row) => display(row.incident_number || row.incident, 'Organization-wide') },
    { key: 'channel', header: 'Channel', render: (row) => <Badge tone="blue">{display(row.channel, 'in_app')}</Badge> },
    { key: 'audience', header: 'Audience', render: (row) => display(row.audience) },
    { key: 'status', header: 'Status', render: (row) => <Badge tone={toneFor(row.status)}>{display(row.status, 'draft')}</Badge> },
    { key: 'created', header: 'Published', render: (row) => formatDate(row.sent_at || row.created_at || row.published_at, true) }
  ];

  const templateColumns: Column<Record<string, unknown>>[] = [
    { key: 'name', header: 'Template', render: (row) => <strong>{display(row.name, 'Template')}</strong> },
    { key: 'subject', header: 'Subject', render: (row) => display(row.subject) },
    { key: 'channel', header: 'Channel', render: (row) => <Badge tone="blue">{display(row.channel, 'in_app')}</Badge> },
    { key: 'audience', header: 'Audience', render: (row) => display(row.audience) },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="header-actions">
          <Button size="sm" variant="ghost" onClick={() => { applyTemplate(String(row.id)); setModalOpen(true); }}>Use</Button>
          <Button size="sm" variant="ghost" onClick={() => void removeTemplate(row.id)}>Delete</Button>
        </div>
      )
    }
  ];

  return (
    <div className="page-stack">
      <SectionHeader title="Communication center" subtitle="Publish announcements, reuse templates, and manage operational notifications." actions={<><Button variant="secondary" onClick={() => setTemplateOpen(true)}>+ New template</Button><Button onClick={() => setModalOpen(true)}>+ Send communication</Button></>} />
      {error && <ErrorState message={error} onRetry={() => void load()} />}
      {loading ? <LoadingState /> : (
        <div className="stat-grid stat-grid-four">
          <Card className="mini-card"><span className="mini-label">Announcements</span><strong>{communications.length}</strong></Card>
          <Card className="mini-card"><span className="mini-label">Notifications</span><strong>{notifications.length}</strong></Card>
          <Card className="mini-card"><span className="mini-label">Unread</span><strong>{unread.length}</strong></Card>
          <Card className="mini-card"><span className="mini-label">Templates</span><strong>{templates.length}</strong></Card>
        </div>
      )}

      <Card title="Message templates" subtitle="Reusable subject and body copy for routine updates">
        <DataTable columns={templateColumns} rows={templates as Record<string, unknown>[]} loading={loading} empty="No templates yet. Create one for incident opens, updates, and resolutions." keyOf={(row, index) => String(row.id ?? index)} />
      </Card>

      <Card title="Announcements" subtitle="Organization-wide communications">
        <DataTable columns={columns} rows={communications as Record<string, unknown>[]} loading={loading} empty="No announcements have been published." keyOf={(row, index) => String(row.id ?? index)} />
      </Card>

      <Card title="Notifications" subtitle="Items requiring your acknowledgement" actions={unread.length ? <Button size="sm" variant="ghost" onClick={() => void markAll()}>Mark all read</Button> : undefined}>
        {notifications.length ? (
          <div className="notification-list">
            {notifications.map((entry, index) => {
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
        ) : <EmptyState title="Inbox clear" message="There are no notifications for this organization." />}
      </Card>

      {unread.length > 0 && <Notice kind="info">{unread.length} notification{unread.length === 1 ? '' : 's'} unread. Acknowledge them to keep the command picture accurate.</Notice>}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Send communication"
        subtitle="Send a notification or email to the selected audience."
        footer={<><Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button><Button form="communication-form" type="submit" loading={saving}>Send</Button></>}
      >
        <form id="communication-form" className="form-stack" onSubmit={send}>
          <Field label="Template">
            <Select value={form.template} onChange={(event) => applyTemplate(event.target.value)}>
              <option value="">Start from scratch</option>
              {templates.map((entry, index) => {
                const template = entry as Record<string, unknown>;
                return <option key={String(template.id ?? index)} value={String(template.id ?? '')}>{display(template.name, 'Template')}</option>;
              })}
            </Select>
          </Field>
          <Field label="Incident" hint="Required for department and incident team audiences">
            <Select value={form.incident} onChange={(event) => setForm({ ...form, incident: event.target.value })}>
              <option value="">No linked incident</option>
              {incidents.map((incident) => <option key={incident.id} value={incident.id}>{display(incident.title, `Incident #${incident.id}`)}</option>)}
            </Select>
          </Field>
          <Field label="Subject"><Input value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} required /></Field>
          <Field label="Message"><Textarea rows={5} value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} required /></Field>
          <div className="form-row"><Field label="Channel"><Select value={form.channel} onChange={(event) => setForm({ ...form, channel: event.target.value })}>{channels.map((channel) => <option key={channel.value} value={channel.value}>{channel.label}</option>)}</Select></Field><Field label="Audience"><Select value={form.audience} onChange={(event) => setForm({ ...form, audience: event.target.value })}>{audiences.map((audience) => <option key={audience.value} value={audience.value}>{audience.label}</option>)}</Select></Field></div>
        </form>
      </Modal>

      <Modal
        open={templateOpen}
        onClose={() => setTemplateOpen(false)}
        title="New message template"
        subtitle="Save standard copy for incident updates and resolutions."
        footer={<><Button variant="secondary" onClick={() => setTemplateOpen(false)}>Cancel</Button><Button form="template-form" type="submit" loading={saving}>Save template</Button></>}
      >
        <form id="template-form" className="form-stack" onSubmit={saveTemplate}>
          <Field label="Name"><Input value={templateForm.name} onChange={(event) => setTemplateForm({ ...templateForm, name: event.target.value })} required /></Field>
          <Field label="Subject"><Input value={templateForm.subject} onChange={(event) => setTemplateForm({ ...templateForm, subject: event.target.value })} required /></Field>
          <Field label="Body"><Textarea rows={5} value={templateForm.body} onChange={(event) => setTemplateForm({ ...templateForm, body: event.target.value })} required /></Field>
          <div className="form-row"><Field label="Channel"><Select value={templateForm.channel} onChange={(event) => setTemplateForm({ ...templateForm, channel: event.target.value })}>{channels.map((channel) => <option key={channel.value} value={channel.value}>{channel.label}</option>)}</Select></Field><Field label="Audience"><Select value={templateForm.audience} onChange={(event) => setTemplateForm({ ...templateForm, audience: event.target.value })}>{audiences.map((audience) => <option key={audience.value} value={audience.value}>{audience.label}</option>)}</Select></Field></div>
        </form>
      </Modal>
    </div>
  );
}
