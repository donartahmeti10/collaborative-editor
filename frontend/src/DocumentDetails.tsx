import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { request } from './api';
import type { Member, Revision, RevisionContent, SharedDocument } from './api';

type Props = { document: SharedDocument; token: string };

const DocumentDetails = ({ document, token }: Props) => {
  const [members, setMembers] = useState<Member[]>([]);
  const [history, setHistory] = useState<Revision[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'EDITOR' | 'VIEWER'>('VIEWER');
  const [selected, setSelected] = useState<RevisionContent | null>(null);
  const [message, setMessage] = useState('');
  const path = '/documents/' + document.id;

  const load = async () => {
    try {
      setHistory(await request<Revision[]>(path + '/history', token));
      if (document.role === 'OWNER') setMembers(await request<Member[]>(path + '/members', token));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Request failed');
    }
  };

  useEffect(() => {
    void load();
  }, [path, token, document.role]);

  const share = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      await request<void>(path + '/members', token, 'POST', { email, role });
      setEmail('');
      setMessage('Access updated');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Request failed');
    }
  };

  const remove = async (id: string) => {
    try {
      await request<void>(path + '/members/' + id, token, 'DELETE');
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Request failed'); }
  };

  const openVersion = async (id: string) => {
    try { setSelected(await request<RevisionContent>(path + '/history/' + id, token)); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Request failed'); }
  };

  return (
    <section className="mt-4 grid gap-4 md:grid-cols-2">
      {document.role === 'OWNER' && (
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="mb-3 font-bold">Share document</h3>
          <form onSubmit={share} className="flex flex-wrap gap-2">
            <input type="email" aria-label="Share email" required placeholder="User email" value={email}
              onChange={(e) => setEmail(e.target.value)} />
            <select aria-label="Role" className="rounded-md border border-slate-300 p-2" value={role}
              onChange={(e) => setRole(e.target.value === 'EDITOR' ? 'EDITOR' : 'VIEWER')}>
              <option value="VIEWER">Viewer</option><option value="EDITOR">Editor</option>
            </select>
            <button className="primary-button">Share</button>
          </form>
          <ul className="mt-3 space-y-2">
            {members.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center justify-between rounded bg-slate-50 p-2 text-sm">
                <span>{member.name} ({member.role})</span>
                {member.role !== 'OWNER' && <button className="text-red-600" type="button"
                  onClick={() => remove(member.id)}>Remove</button>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="mb-3 flex justify-between">
          <h3 className="font-bold">Version history</h3>
          <button type="button" className="text-sm text-[#315bbb]" onClick={load}>Refresh</button>
        </div>
        {history.length === 0 && <p className="text-sm text-slate-500">No saved versions yet.</p>}
        <ul className="max-h-56 overflow-auto">
          {history.map((revision) => (
            <li key={revision.id}>
              <button type="button" className="w-full rounded p-2 text-left text-sm hover:bg-slate-100"
                onClick={() => openVersion(revision.id)}>{new Date(revision.createdAt).toLocaleString()}</button>
            </li>
          ))}
        </ul>
        {selected && <pre className="mt-3 whitespace-pre-wrap rounded bg-slate-50 p-3 text-sm">{selected.text}</pre>}
      </div>
      {message && <p role="status" className="text-sm text-slate-600">{message}</p>}
    </section>
  );
};

export default DocumentDetails;
