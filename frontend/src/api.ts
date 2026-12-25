export type Role = 'OWNER' | 'EDITOR' | 'VIEWER';
export type Account = { id: string; name: string; email: string };
export type Session = { user: Account; token: string };
export type SharedDocument = { id: string; title: string; updatedAt: string; role: Role };
export type Member = Account & { role: Role };
export type Revision = { id: string; createdAt: string };
export type RevisionContent = Revision & { text: string };

const baseURL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:3002';
const sessionKey = 'editor-session';

export const loadSession = (): Session | null => {
  try {
    const session = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
    return session && typeof session.token === 'string' &&
      typeof session.user?.id === 'string' && typeof session.user?.name === 'string' ? session : null;
  } catch {
    return null;
  }
};

export const saveSession = (session: Session | null) => {
  if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
  else sessionStorage.removeItem(sessionKey);
};

export const request = async <T>(path: string, token?: string, method = 'GET', body?: object): Promise<T> => {
  const response = await fetch(baseURL + '/api' + path, {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || 'Request failed');
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
};
