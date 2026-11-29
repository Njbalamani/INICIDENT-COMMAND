import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDelete, apiGet, apiPatch, apiPost, type Paginated } from '../lib/api';
import { display, initials, roleOf, rowsOf } from '../lib/format';
import type { User } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { Avatar, Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, LoadingState, Modal, Notice, SectionHeader, Select, type Column } from '../components/UI';

type EditState = { user: User };
type RoleOption = { value: string; label: string };
type CreateForm = { username: string; password: string; email: string; first_name: string; last_name: string; role: string; department: string };

const initialCreate: CreateForm = { username: '', password: '', email: '', first_name: '', last_name: '', role: 'response_team_member', department: '' };

function nestedId(value: unknown): string {
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    return object.id !== undefined ? String(object.id) : '';
  }
  return value === null || value === undefined ? '' : String(value);
}

export function Users() {
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<unknown[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<EditState | null>(null);
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', role: 'response_team_member', department: '', is_active: true });
  const [createForm, setCreateForm] = useState<CreateForm>(initialCreate);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      apiGet<Paginated<User> | User[]>('/api/auth/users/?page_size=100'),
      apiGet<Paginated<unknown> | unknown[]>('/api/departments/?page_size=100'),
      apiGet<{ roles: RoleOption[] }>('/api/roles/').catch(() => ({ roles: [] }))
    ]);
    if (results[0].status === 'fulfilled') setUsers(rowsOf(results[0].value));
    else setError(results[0].reason instanceof Error ? results[0].reason.message : 'Unable to load users');
    if (results[1].status === 'fulfilled') setDepartments(rowsOf(results[1].value));
    if (results[2].status === 'fulfilled') setRoles(results[2].value.roles || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openEditor = (user: User) => {
    setEditing({ user });
    setForm({
      first_name: user.first_name || '',
      last_name: user.last_name || '',
      email: user.email || '',
      role: user.role && roles.some((option) => option.value === user.role) ? user.role : initialCreate.role,
      department: nestedId(user.department),
      is_active: user.is_active !== false
    });
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await apiPatch(`/api/auth/users/${editing.user.id}/`, {
        first_name: form.first_name,
        last_name: form.last_name,
        email: form.email,
        role: form.role,
        department: form.department || undefined,
        is_active: form.is_active
      });
      toast.success('User updated.');
      setEditing(null);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to update user');
    } finally {
      setSaving(false);
    }
  };

  const createUser = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/api/auth/users/', createForm);
      toast.success('User account created.');
      setCreateOpen(false);
      setCreateForm(initialCreate);
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to create user');
    } finally {
      setSaving(false);
    }
  };

  const toggleUser = async (user: User) => {
    try {
      await apiPatch(`/api/auth/users/${user.id}/`, { is_active: user.is_active === false });
      toast.success(user.is_active === false ? 'Account activated.' : 'Account deactivated.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to update account status');
    }
  };

  const deleteUser = async (user: User) => {
    try {
      await apiDelete(`/api/auth/users/${user.id}/`);
      toast.success('User deleted.');
      await load();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to delete user');
    }
  };

  const columns: Column<User>[] = [
    { key: 'user', header: 'User', render: (row) => <div className="person-cell"><Avatar name={initials(display(row, row.username))} /><div><strong>{display(row, row.username)}</strong><span className="cell-sub">@{row.username}</span></div></div> },
    { key: 'email', header: 'Email', render: (row) => display(row.email) },
    { key: 'role', header: 'Role', render: (row) => <Badge tone="purple">{roleOf(row)}</Badge> },
    { key: 'department', header: 'Department', render: (row) => display(row.department) },
    { key: 'status', header: 'Status', render: (row) => <Badge tone={row.is_active === false ? 'red' : 'green'}>{row.is_active === false ? 'inactive' : 'active'}</Badge> },
    {
      key: 'action',
      header: '',
      render: (row) => (
        <div className="header-actions">
          <Button size="sm" variant="ghost" onClick={() => openEditor(row)}>Edit</Button>
          <Button size="sm" variant="ghost" onClick={() => void toggleUser(row)}>{row.is_active === false ? 'Activate' : 'Deactivate'}</Button>
          <Button size="sm" variant="ghost" onClick={() => void deleteUser(row)}>Delete</Button>
        </div>
      )
    }
  ];

  return (
    <div className="page-stack">
      <SectionHeader title="User management" subtitle="Review organization members and maintain roles, departments and access status." actions={<div className="header-actions"><Button size="sm" variant="secondary" onClick={() => void load()}>Refresh</Button><Button size="sm" onClick={() => setCreateOpen(true)}>+ Add user</Button></div>} />
      <Notice kind="info">Accounts created here inherit the current organization. Deleting a user permanently removes the account and cannot be undone.</Notice>
      {error && <ErrorState message={error} onRetry={() => void load()} />}
      <Card title="Organization members" subtitle={`${users.length} account${users.length === 1 ? '' : 's'} in scope`}>
        {loading ? <LoadingState /> : users.length ? <DataTable columns={columns} rows={users} keyOf={(row) => row.id} /> : <EmptyState title="No users found" message="No accounts are visible for this organization." />}
      </Card>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title="Update user"
        subtitle={editing ? `Editing @${editing.user.username}` : ''}
        footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button form="user-form" type="submit" loading={saving}>Save changes</Button></>}
      >
        <form id="user-form" className="form-stack" onSubmit={save}>
          <div className="form-row"><Field label="First name"><Input value={form.first_name} onChange={(event) => setForm({ ...form, first_name: event.target.value })} /></Field><Field label="Last name"><Input value={form.last_name} onChange={(event) => setForm({ ...form, last_name: event.target.value })} /></Field></div>
          <Field label="Email"><Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Field>
          <div className="form-row">
            <Field label="Role"><Select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>{roles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</Select></Field>
            <Field label="Department"><Select value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })}><option value="">Unassigned</option>{departments.map((item, index) => { const value = item as { id?: string | number }; return <option key={value?.id ?? index} value={value?.id ?? ''}>{display(item, 'Department')}</option>; })}</Select></Field>
          </div>
          <label className="check-row"><input type="checkbox" checked={form.is_active} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} /> Account active</label>
        </form>
      </Modal>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add organization user"
        subtitle="Create an account with a temporary password that the user should change after signing in."
        footer={<><Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button><Button form="create-user-form" type="submit" loading={saving}>Create user</Button></>}
      >
        <form id="create-user-form" className="form-stack" onSubmit={createUser}>
          <div className="form-row"><Field label="Username"><Input value={createForm.username} onChange={(event) => setCreateForm({ ...createForm, username: event.target.value })} required /></Field><Field label="Temporary password"><Input type="password" value={createForm.password} onChange={(event) => setCreateForm({ ...createForm, password: event.target.value })} required /></Field></div>
          <Field label="Email"><Input type="email" value={createForm.email} onChange={(event) => setCreateForm({ ...createForm, email: event.target.value })} /></Field>
          <div className="form-row"><Field label="First name"><Input value={createForm.first_name} onChange={(event) => setCreateForm({ ...createForm, first_name: event.target.value })} /></Field><Field label="Last name"><Input value={createForm.last_name} onChange={(event) => setCreateForm({ ...createForm, last_name: event.target.value })} /></Field></div>
          <div className="form-row">
            <Field label="Role"><Select value={createForm.role} onChange={(event) => setCreateForm({ ...createForm, role: event.target.value })}>{roles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</Select></Field>
            <Field label="Department"><Select value={createForm.department} onChange={(event) => setCreateForm({ ...createForm, department: event.target.value })}><option value="">Unassigned</option>{departments.map((item, index) => { const value = item as { id?: string | number }; return <option key={value?.id ?? index} value={value?.id ?? ''}>{display(item, 'Department')}</option>; })}</Select></Field>
          </div>
        </form>
      </Modal>
    </div>
  );
}
