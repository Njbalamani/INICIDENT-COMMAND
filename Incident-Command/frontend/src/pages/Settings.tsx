import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiGet, apiHealth, apiPatch, apiPost, externalApiUrl, getPreference, setPreference } from '../lib/api';
import { display, roleOf } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, LoadingState, Notice, SectionHeader, Select } from '../components/UI';

type OrgForm = { name: string; description: string; timezone: string; contact_email: string };
type NotificationPreferences = {
  in_app_enabled: boolean;
  email_enabled: boolean;
  incident: boolean;
  task: boolean;
  escalation: boolean;
  continuity: boolean;
  recovery: boolean;
  system: boolean;
};

export function Settings() {
  const { user, organization, slug, refreshProfile } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState<OrgForm>({ name: '', description: '', timezone: '', contact_email: '' });
  const [density, setDensity] = useState(getPreference('density'));
  const [motion, setMotion] = useState(getPreference('motion'));
  const [loading, setLoading] = useState(true);
  const [healthy, setHealthy] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [passwordForm, setPasswordForm] = useState({ current_password: '', new_password: '', confirm_password: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const health = await apiHealth();
    setHealthy(health);
    const notificationPreferences = await apiGet<NotificationPreferences>('/api/notification-preferences/').catch(() => null);
    setPreferences(notificationPreferences);
    try {
      const org = await apiGet<Record<string, unknown>>('/api/organizations/current/');
      setForm({
        name: display(org.name, ''),
        description: display(org.description, ''),
        timezone: display(org.timezone, ''),
        contact_email: display(org.contact_email || org.email, '')
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load organization profile');
      setForm({
        name: display(organization?.name, ''),
        description: display(organization?.description, ''),
        timezone: display(organization?.timezone, ''),
        contact_email: display(organization?.contact_email, '')
      });
    } finally {
      setLoading(false);
    }
  }, [organization]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveOrganization = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPatch('/api/organizations/current/', form);
      await refreshProfile();
      toast.success('Organization profile saved.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to save organization profile');
    } finally {
      setSaving(false);
    }
  };

  const savePreferences = () => {
    setPreference('density', density);
    setPreference('motion', motion);
    toast.success('Display preferences applied.');
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      toast.error('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/api/auth/me/change-password/', {
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password
      });
      setPasswordForm({ current_password: '', new_password: '', confirm_password: '' });
      toast.success('Password changed successfully.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to change password');
    } finally {
      setSaving(false);
    }
  };

  const saveNotifications = async (event: FormEvent) => {
    event.preventDefault();
    if (!preferences) return;
    setSaving(true);
    try {
      const saved = await apiPatch<NotificationPreferences>('/api/notification-preferences/', preferences);
      setPreferences(saved);
      toast.success('Notification preferences saved.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to save notification preferences');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-stack">
      <SectionHeader title="Settings" subtitle="Organization profile and local display preferences. Secrets are never displayed here." />

      {error && <ErrorState message={error} onRetry={() => void load()} />}
      {loading ? <LoadingState /> : (
        <div className="settings-grid">
          <Card title="Organization profile" subtitle="Values are read from the current organization endpoint">
            <form className="form-stack" onSubmit={saveOrganization}>
              <Field label="Organization name"><Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></Field>
              <Field label="Organization slug" hint="Managed by your backend administrator."><Input value={display(organization?.slug || slug)} disabled /></Field>
              <Field label="Description"><Input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
              <div className="form-row"><Field label="Timezone"><Input value={form.timezone} onChange={(event) => setForm({ ...form, timezone: event.target.value })} placeholder="UTC" /></Field><Field label="Contact email"><Input type="email" value={form.contact_email} onChange={(event) => setForm({ ...form, contact_email: event.target.value })} /></Field></div>
              <div className="form-actions"><Button type="submit" loading={saving}>Save profile</Button></div>
            </form>
          </Card>
          <div className="settings-side">
            <Card title="Environment">
              <div className="key-value-grid">
                <div className="key-value"><span>API status</span><div><Badge tone={healthy ? 'green' : 'red'}>{healthy ? 'Healthy' : 'Offline'}</Badge></div></div>
                <div className="key-value"><span>API base</span><div>{externalApiUrl('') || 'same origin'}</div></div>
                <div className="key-value"><span>Organization</span><div>{slug || '—'}</div></div>
                <div className="key-value"><span>Signed in as</span><div>{display(user, user?.username || '—')}</div></div>
                <div className="key-value"><span>Role</span><div><Badge tone="purple">{roleOf(user)}</Badge></div></div>
              </div>
              <div className="link-row"><a href={externalApiUrl('/api/schema/')} target="_blank" rel="noreferrer">OpenAPI schema ↗</a><a href={externalApiUrl('/api/docs/')} target="_blank" rel="noreferrer">API docs ↗</a></div>
            </Card>
            <Card title="Display preferences" subtitle="Stored only in this browser">
              <div className="form-stack">
                <Field label="Interface density"><Select value={density} onChange={(event) => setDensity(event.target.value)}><option value="comfy">Comfortable</option><option value="compact">Compact</option></Select></Field>
                <Field label="Motion"><Select value={motion} onChange={(event) => setMotion(event.target.value)}><option value="full">Full animations</option><option value="reduced">Reduced motion</option></Select></Field>
                <div className="form-actions"><Button variant="secondary" onClick={savePreferences}>Apply preferences</Button></div>
              </div>
            </Card>
          </div>
        </div>
      )}

      <Card title="Notification preferences" subtitle="Control which events reach you in-app and by email">
        {preferences ? (
          <form className="form-stack" onSubmit={saveNotifications}>
            <div className="checklist-grid">
              <Field label="In-app notifications"><Select value={preferences.in_app_enabled ? 'on' : 'off'} onChange={(event) => setPreferences({ ...preferences, in_app_enabled: event.target.value === 'on' })}><option value="on">Enabled</option><option value="off">Disabled</option></Select></Field>
              <Field label="Email notifications"><Select value={preferences.email_enabled ? 'on' : 'off'} onChange={(event) => setPreferences({ ...preferences, email_enabled: event.target.value === 'on' })}><option value="on">Enabled</option><option value="off">Disabled</option></Select></Field>
            </div>
            <div className="checklist-grid preference-categories">
              {(['incident', 'task', 'escalation', 'continuity', 'recovery', 'system'] as const).map((category) => (
                <Field key={category} label={category[0].toUpperCase() + category.slice(1)}>
                  <Select value={preferences[category] ? 'on' : 'off'} onChange={(event) => setPreferences({ ...preferences, [category]: event.target.value === 'on' })}>
                    <option value="on">Notify me</option>
                    <option value="off">Mute</option>
                  </Select>
                </Field>
              ))}
            </div>
            <div className="form-actions"><Button type="submit" loading={saving}>Save notification preferences</Button></div>
          </form>
        ) : <EmptyState title="Preferences unavailable" message="Notification preferences will appear once the backend is reachable." />}
      </Card>

      <Card title="Change password" subtitle="Requires your current password and applies Django password validation">
        <form className="form-stack" onSubmit={changePassword}>
          <Field label="Current password"><Input type="password" value={passwordForm.current_password} onChange={(event) => setPasswordForm({ ...passwordForm, current_password: event.target.value })} required /></Field>
          <div className="form-row">
            <Field label="New password"><Input type="password" value={passwordForm.new_password} onChange={(event) => setPasswordForm({ ...passwordForm, new_password: event.target.value })} required /></Field>
            <Field label="Confirm new password"><Input type="password" value={passwordForm.confirm_password} onChange={(event) => setPasswordForm({ ...passwordForm, confirm_password: event.target.value })} required /></Field>
          </div>
          <div className="form-actions"><Button type="submit" loading={saving}>Change password</Button></div>
        </form>
      </Card>

      <Notice kind="info">Authentication tokens are held in browser storage for session continuity and are never shown in this interface.</Notice>
      {!healthy && <EmptyState title="API unavailable" message="Some settings may not persist until the backend is reachable." />}
    </div>
  );
}
