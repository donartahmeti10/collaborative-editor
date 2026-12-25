import { useState, useEffect } from 'react';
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
import { documentFromUrl, getUser, normalizeDocumentName } from './utils';
import type { User, Author, Connection, RoomProps, EditorProps, ToolbarAction } from './types';
import './App.css';

const App = () => {
  const [documentName, setDocumentName] = useState(documentFromUrl);
  const [roomInput, setRoomInput] = useState(documentName);
  const [user, setUser] = useState<User>(getUser);
  const [notice, setNotice] = useState('');
  const [pendingChanges, setPendingChanges] = useState(false);

  useEffect(() => {
    const onBack = () => {
      if (pendingChanges) {
        const url = new URL(window.location.href);
        url.searchParams.set('doc', documentName);
        window.history.pushState(null, '', url);
        setNotice('Wait for changes to sync before opening another document.');
        return;
      }
      const name = documentFromUrl();
      setDocumentName(name);
      setRoomInput(name);
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, [documentName, pendingChanges]);

  useEffect(() => {
    if (!pendingChanges) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pendingChanges]);

  const openDocument = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pendingChanges) {
      setNotice('Wait for changes to sync before opening another document.');
      return;
    }
    const name = normalizeDocumentName(roomInput);
    if (!name) {
      setNotice('Use 1–64 letters, numbers or hyphens for the document name.');
      return;
    }
    setNotice('');
    const url = new URL(window.location.href);
    url.searchParams.set('doc', name);
    window.history.pushState(null, '', url);
    setDocumentName(name);
    setRoomInput(name);
  };

  const copyLink = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('doc', documentName);
    try {
      await navigator.clipboard.writeText(url.href);
      setNotice('Document link copied.');
    } catch {
      setNotice('Copy this link: ' + url.href);
    }
  };

  return (
    <div className="min-h-screen bg-[#f2f4f7] text-[#202b3b]">
      <header className="min-h-[76px] px-[max(4vw,20px)] py-[15px] bg-white border-b border-[#dce1e8] flex flex-col items-start gap-3 md:flex-row md:items-center md:justify-between md:gap-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-[9px] bg-[#315bbb] text-2xl font-bold text-white" aria-hidden="true">C</span>
          <div>
            <h1 className="mb-1 text-xl font-bold">Collaborative Editor</h1>
            <p className="text-[13px] text-[#687487]">Real-time document workspace</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[13px] text-[#687487]">
          <label htmlFor="display-name">Your name</label>
          <input className="max-w-[150px]" id="display-name" maxLength={32} value={user.name}
            onChange={(e) => setUser({ ...user, name: e.target.value })} />
        </div>
      </header>
      <main className="mx-auto mt-6 w-[96%] max-w-[1250px] md:mt-[34px]">
        <div className="mb-[18px] flex flex-col items-start gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="mb-2 text-[11px] font-bold tracking-[1px] text-[#6b788b]">DOCUMENT</p>
            <h2 className="break-words text-[26px] font-bold">{documentName}</h2>
          </div>
          <DocumentForm value={roomInput} onChange={setRoomInput}
            onSubmit={openDocument} onCopy={copyLink} />
        </div>
        {notice && <p className="mb-3 rounded-md bg-[#eaf0fd] p-3 text-[#2b4f94] break-words" role="status">{notice}</p>}
        <DocumentRoom key={documentName} documentName={documentName} user={user}
          onPendingChange={setPendingChanges} />
        <p className="my-4 mb-[25px] text-center text-xs text-[#6d7889]">Enter a name to open or create another document.</p>
      </main>
    </div>
  );
};

const DocumentRoom = ({ documentName, user, onPendingChange }: RoomProps) => {
  const [connection, setConnection] = useState<Connection | null>(null);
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
      onAuthenticationFailed: () => setStatus('unavailable'),
    });
    setConnection({ document, provider });

    return () => {
      provider.destroy();
      document.destroy();
    };
  }, [documentName, onPendingChange]);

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
        <DocumentEditor connection={connection} user={user} /> :
        <div className="grid min-h-[505px] place-items-center p-5 text-center text-[#627083]" role="status">Waiting for the document server. Start the backend on port 3001.</div>}
    </section>
  );
};

const DocumentEditor = ({ connection, user }: EditorProps) => {
  const editor = useEditor({
    immediatelyRender: false,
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
      <div className="toolbar flex flex-wrap items-center gap-[5px] border-b border-[#e5e8ee] p-2 md:px-3.5 md:py-2.5" role="group" aria-label="Text formatting">
        <button type="button" disabled={!formatting?.canUndo} onClick={() => editor.chain().focus().undo().run()}>Undo</button>
        <button type="button" disabled={!formatting?.canRedo} onClick={() => editor.chain().focus().redo().run()}>Redo</button>
        <span className="h-[25px] w-px bg-[#dce1e8]" />
        {styles.map(({ label, key, action }) => (
          <button type="button" key={key} aria-pressed={Boolean(formatting?.[key])}
            className={formatting?.[key] ? 'active' : ''}
            onMouseDown={(e) => e.preventDefault()} onClick={action}>{label}</button>
        ))}
      </div>
      <div className="min-h-[530px] bg-[#f8f9fb] p-3 md:p-7">
        <EditorContent editor={editor} />
      </div>
    </>
  );
};

export default App;
