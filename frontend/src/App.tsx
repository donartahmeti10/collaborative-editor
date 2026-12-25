import { useState, useEffect, useCallback } from 'react';
import type { FormEvent } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCaret from '@tiptap/extension-collaboration-caret';
import Highlight from '@tiptap/extension-highlight';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import { HocuspocusProvider } from '@hocuspocus/provider';
import * as Y from 'yjs';
import DocumentForm from './DocumentForm';
import AuthForm from './AuthForm';
import DocumentDetails from './DocumentDetails';
import { request, loadSession, saveSession } from './api';
import type { Session, SharedDocument } from './api';
import { documentFromUrl, getUser, normalizeDocumentName } from './utils';
import type { User, Author, Connection, RoomProps, EditorProps, ToolbarAction } from './types';
import './App.css';

const App = () => {
  const [session, setSession] = useState<Session | null>(loadSession);
  const [checking, setChecking] = useState(Boolean(session));

  useEffect(() => {
    if (!session) { setChecking(false); return; }
    request('/me', session.token).catch(() => {
      saveSession(null);
      setSession(null);
    }).finally(() => setChecking(false));
  }, [session]);

  const login = (value: Session) => {
    saveSession(value);
    setSession(value);
  };

  const logout = async () => {
    try {
      if (session) await request('/logout', session.token, 'POST');
    } finally {
      saveSession(null);
      setSession(null);
    }
  };

  if (checking) return <div className="p-6">Loading...</div>;
  if (!session) return <AuthForm onLogin={login} />;
  return <Workspace session={session} onLogout={logout} />;
};

const Workspace = ({ session, onLogout }: { session: Session; onLogout: () => void }) => {
  const [documents, setDocuments] = useState<SharedDocument[]>([]);
  const [documentId, setDocumentId] = useState(documentFromUrl);
  const [roomInput, setRoomInput] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingChanges, setPendingChanges] = useState(false);
  const [details, setDetails] = useState(false);
  const [color] = useState(() => getUser().color);
  const user: User = { name: session.user.name, color };
  const active = documents.find((document) => document.id === documentId);

  const updateAccess = useCallback((id: string, writable: boolean | null) => {
    setDocuments((previous) => writable === null
      ? previous.filter((document) => document.id !== id)
      : previous.map((document) => document.id !== id || document.role === 'OWNER'
        ? document : { ...document, role: writable ? 'EDITOR' : 'VIEWER' }));
  }, []);

  const loadDocuments = async () => {
    try {
      const list = await request<SharedDocument[]>('/documents', session.token);
      setDocuments(list);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Request failed');
    }
  };

  useEffect(() => { void loadDocuments(); }, [session.token]);

  useEffect(() => {
    const onBack = () => {
      if (pendingChanges) {
        const url = new URL(window.location.href);
        url.searchParams.set('doc', documentId);
        window.history.pushState(null, '', url);
        setNotice('Wait for changes to sync before opening another document.');
        return;
      }
      setDocumentId(documentFromUrl());
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, [documentId, pendingChanges]);

  useEffect(() => {
    if (!pendingChanges) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pendingChanges]);

  const selectDocument = (id: string) => {
    if (pendingChanges) {
      setNotice('Wait for changes to sync before opening another document.');
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.set('doc', id);
    window.history.pushState(null, '', url);
    setDocumentId(id);
    setNotice('');
    setDetails(false);
  };

  const openDocument = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pendingChanges) {
      setNotice('Wait for changes to sync before opening another document.');
      return;
    }
    const title = normalizeDocumentName(roomInput);
    if (!title) {
      setNotice('Enter a document name.');
      return;
    }
    try {
      const created = await request<SharedDocument>('/documents', session.token, 'POST', { title });
      setDocuments((previous) => [created, ...previous]);
      selectDocument(created.id);
      setRoomInput('');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Request failed');
    }
  };

  const copyLink = async () => {
    if (!active) { setNotice('Choose a document first.'); return; }
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice('Document link copied.');
    } catch {
      setNotice('Copy this link: ' + window.location.href);
    }
  };

  const logout = () => {
    if (pendingChanges) { setNotice('Wait for changes to sync before signing out.'); return; }
    onLogout();
  };

  return (
    <div className="min-h-screen bg-[#f2f4f7] text-[#202b3b]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-[max(4vw,20px)] py-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-[9px] bg-[#315bbb] text-2xl font-bold text-white">C</span>
          <h1 className="text-xl font-bold">Collaborative Editor</h1>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span>{session.user.name}</span>
          <button className="secondary-button" type="button" onClick={logout}>Sign out</button>
        </div>
      </header>
      <main className="mx-auto mt-6 w-[96%] max-w-[1250px]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <select aria-label="Documents" className="max-w-full rounded-md border border-slate-300 bg-white p-2"
            value={active?.id || ''} onChange={(e) => selectDocument(e.target.value)}>
            <option value="" disabled>Select document</option>
            {documents.map((document) => <option key={document.id} value={document.id}>{document.title}</option>)}
          </select>
          <button className="secondary-button" type="button" onClick={loadDocuments}>Refresh</button>
          <DocumentForm value={roomInput} onChange={setRoomInput} onSubmit={openDocument} onCopy={copyLink} />
        </div>
        {notice && <p className="mb-3 rounded-md bg-[#eaf0fd] p-3 text-[#2b4f94] break-words" role="status">{notice}</p>}
        {active ? <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="break-words text-[26px] font-bold">{active.title}</h2>
              <span className="rounded bg-slate-200 px-2 py-1 text-xs">{active.role}</span>
            </div>
            <button type="button" className="secondary-button" onClick={() => setDetails(!details)}>
              {details ? 'Hide details' : 'Share / History'}
            </button>
          </div>
          <DocumentRoom key={active.id} documentName={active.id} user={user}
            token={session.token} role={active.role} onPendingChange={setPendingChanges} onAccessChange={updateAccess} />
          {details && <DocumentDetails key={'details-' + active.id} document={active} token={session.token} />}
        </> : <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-500">
          {documentId ? 'Document not found or access not granted.' : 'Choose or create a document.'}
        </div>}
      </main>
    </div>
  );
};

const DocumentRoom = ({ documentName, user, token, role, onPendingChange, onAccessChange }: RoomProps) => {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [editable, setEditable] = useState(role !== 'VIEWER');
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'unavailable'>('connecting');
  const [ready, setReady] = useState(false);
  const [synced, setSynced] = useState(false);
  const [unsynced, setUnsynced] = useState(0);
  const [authors, setAuthors] = useState<Author[]>([]);

  useEffect(() => {
    const document = new Y.Doc();
    const provider = new HocuspocusProvider({
      url: 'ws://127.0.0.1:3001',
      name: documentName,
      document,
      token,
      onAuthenticated: ({ scope }) => {
        const writable = scope === 'read-write';
        setEditable(writable);
        onAccessChange(documentName, writable);
      },
      onClose: ({ event }) => { if (event?.reason === 'Access changed') setEditable(false); },
      onStatus: ({ status }) => {
        setStatus(status);
        if (status !== 'connected') setSynced(false);
      },
      onSynced: ({ state }) => {
        setSynced(state);
        if (state) setReady(true);
      },
      onUnsyncedChanges: ({ number }) => {
        setUnsynced(number);
        onPendingChange(number > 0);
      },
      onAwarenessChange: ({ states }) => {
        setAuthors(states.flatMap((entry) => {
          const author = entry.user as unknown;
          if (entry.clientId === document.clientID || !author || typeof author !== 'object' ||
            !('name' in author) || typeof author.name !== 'string' ||
            !('color' in author) || typeof author.color !== 'string') return [];
          return [{ clientId: entry.clientId, user: { name: author.name, color: author.color } }];
        }));
      },
      onAuthenticationFailed: () => {
        setStatus('unavailable');
        setReady(false);
        onPendingChange(false);
        onAccessChange(documentName, null);
      },
    });
    setConnection({ document, provider });

    return () => {
      provider.destroy();
      document.destroy();
    };
  }, [documentName, token, onPendingChange, onAccessChange]);

  const connected = status === 'connected' && ready;
  const statusText = connected ? (!synced || unsynced ? 'Syncing changes' : 'Synced') :
    (ready ? 'Offline · changes kept in this tab' : status === 'unavailable' ? 'Connection unavailable' : 'Connecting…');

  return (
    <section className="overflow-hidden rounded-lg border border-[#d9dfe8] bg-white" aria-label="Document editor">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e8ee] px-[18px] py-3.5">
        <div className="flex items-center gap-[7px] text-[13px] text-[#566477]" role="status">
          <span className={'status-dot ' + (connected ? 'online' : 'offline')} />
          {statusText}
        </div>
        <span className="flex flex-wrap items-center gap-1.5 text-[13px] text-[#627083]">
          <span className="grid size-[30px] place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: user.color }} title={user.name}>You</span>
          {connected && authors.map(({ clientId, user: author }) => (
            <span className="grid size-[30px] place-items-center rounded-full text-[11px] font-bold text-white" key={clientId} style={{ background: author.color }}
              title={author.name}>{String(author.name || 'Guest').slice(0, 2).toUpperCase()}</span>
          ))}
          <span>{connected ? authors.length + 1 : 1} editing</span>
        </span>
      </div>
      {ready && connection ?
        <DocumentEditor connection={connection} user={user} editable={editable} /> :
        <div className="grid min-h-[505px] place-items-center p-5 text-center text-[#627083]" role="status">{status === 'unavailable' ? 'Access denied or session expired.' : 'Connecting to document...'}</div>}
    </section>
  );
};

const DocumentEditor = ({ connection, user, editable }: EditorProps) => {
  const editor = useEditor({
    immediatelyRender: false,
    editable,
    extensions: [
      StarterKit.configure({ undoRedo: false }),
      TextStyle,
      Color,
      Highlight,
      Collaboration.configure({ document: connection.document }),
      CollaborationCaret.configure({
        provider: connection.provider,
        user: { ...user, name: user.name.trim() || 'Guest' },
      }),
    ],
    editorProps: {
      attributes: { class: 'editor', 'aria-label': 'Document content' },
    },
  }, [connection]);

  useEffect(() => {
    if (editor) editor.commands.updateUser({ ...user, name: user.name.trim() || 'Guest' });
  }, [editor, user]);

  useEffect(() => {
    editor?.setEditable(editable);
  }, [editor, editable]);

  const formatting = useEditorState({
    editor,
    selector: ({ editor }) => {
      if (!editor) return null;
      return {
        heading1: editor.isActive('heading', { level: 1 }),
        heading2: editor.isActive('heading', { level: 2 }),
        blockquote: editor.isActive('blockquote'),
        bulletList: editor.isActive('bulletList'),
        orderedList: editor.isActive('orderedList'),
        codeBlock: editor.isActive('codeBlock'),
        bold: editor.isActive('bold'),
        italic: editor.isActive('italic'),
        underline: editor.isActive('underline'),
        strike: editor.isActive('strike'),
        highlight: editor.isActive('highlight'),
        red: editor.isActive('textStyle', { color: '#c92c39' }),
        canUndo: editor.can().undo(),
        canRedo: editor.can().redo(),
      };
    },
  });

  if (!editor) return null;

  const styles: ToolbarAction[] = [
    { label: 'H1', key: 'heading1', action: () => editor.chain().focus().toggleHeading({ level: 1 }).run() },
    { label: 'H2', key: 'heading2', action: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: 'Quote', key: 'blockquote', action: () => editor.chain().focus().toggleBlockquote().run() },
    { label: 'Bullets', key: 'bulletList', action: () => editor.chain().focus().toggleBulletList().run() },
    { label: 'Numbers', key: 'orderedList', action: () => editor.chain().focus().toggleOrderedList().run() },
    { label: 'Code', key: 'codeBlock', action: () => editor.chain().focus().toggleCodeBlock().run() },
    { label: 'Bold', key: 'bold', action: () => editor.chain().focus().toggleBold().run() },
    { label: 'Italic', key: 'italic', action: () => editor.chain().focus().toggleItalic().run() },
    { label: 'Underline', key: 'underline', action: () => editor.chain().focus().toggleUnderline().run() },
    { label: 'Strike', key: 'strike', action: () => editor.chain().focus().toggleStrike().run() },
    { label: 'Highlight', key: 'highlight', action: () => editor.chain().focus().toggleHighlight().run() },
    { label: 'Red text', key: 'red', action: () => {
      const chain = editor.chain().focus();
      if (formatting?.red) chain.unsetColor().run();
      else chain.setColor('#c92c39').run();
    } },
  ];

  return (
    <>
      {editable && <div className="toolbar flex flex-wrap items-center gap-[5px] border-b border-[#e5e8ee] p-2 md:px-3.5 md:py-2.5" role="group" aria-label="Text formatting">
        <button type="button" disabled={!formatting?.canUndo} onClick={() => editor.chain().focus().undo().run()}>Undo</button>
        <button type="button" disabled={!formatting?.canRedo} onClick={() => editor.chain().focus().redo().run()}>Redo</button>
        <span className="h-[25px] w-px bg-[#dce1e8]" />
        {styles.map(({ label, key, action }) => (
          <button type="button" key={key} aria-pressed={Boolean(formatting?.[key])}
            className={formatting?.[key] ? 'active' : ''}
            onMouseDown={(e) => e.preventDefault()} onClick={action}>{label}</button>
        ))}
      </div>}
      <div className="min-h-[530px] bg-[#f8f9fb] p-3 md:p-7">
        <EditorContent editor={editor} />
      </div>
    </>
  );
};

export default App;
