export type Paginated<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

export type User = {
  id: number | string;
  username: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  role?: string;
  groups?: string[];
  department?: unknown;
  is_active?: boolean;
  [key: string]: unknown;
};

export type Organization = {
  id?: number | string;
  name?: string;
  slug?: string;
  [key: string]: unknown;
};

export type Incident = {
  id: number | string;
  title?: string;
  status?: string;
  severity?: string;
  description?: string;
  [key: string]: unknown;
};

export type Summary = {
  total_incidents?: number;
  active_incidents?: number;
  critical_incidents?: number;
  resolved_incidents?: number;
  mtta_hours?: number;
  mttr_hours?: number;
  [key: string]: unknown;
};

export type TrendPoint = {
  label: string;
  count: number;
};

export type DepartmentPoint = {
  department: string;
  count: number;
};

export type RecoveryPoint = {
  plan: string;
  progress: number;
  tasks: number;
  total: number;
};

export type LiveEvent = {
  type?: string;
  incident?: unknown;
  incident_id?: number | string;
  message?: string;
  timestamp?: string;
  [key: string]: unknown;
};
