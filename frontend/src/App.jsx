import React, { useState, useEffect } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCaret from '@tiptap/extension-collaboration-caret';
import Highlight from '@tiptap/extension-highlight';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import { HocuspocusProvider } from '@hocuspocus/provider';
import * as Y from 'yjs';
import './App.css';

const colors = ['#3366CC', '#BD3464', '#15805A', '#B66A16', '#7447B8', '#1691A6'];
const documentPattern = /^[a-z0-9][a-z0-9-]{0,63}$/;
const documentFromUrl = () => {
  const name = new URLSearchParams(window.location.search).get('doc') || 'team-notes';
  return documentPattern.test(name) ? name : 'team-notes';
};
const getUser = () => {
  const guest = Math.floor(1000 + Math.random() * 9000);
  return { name: 'Guest ' + guest, color: colors[guest % colors.length] };
};

const App = () => {
  const [documentName, setDocumentName] = useState(documentFromUrl);
  const [roomInput, setRoomInput] = useState(documentName);
  const [user, setUser] = useState(getUser);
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
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pendingChanges]);

  const openDocument = (e) => {
    e.preventDefault();
    if (pendingChanges) {
      setNotice('Wait for changes to sync before opening another document.');
      return;
    }
    const name = roomInput.trim().toLowerCase().replace(/\s+/g, '-');
    if (!documentPattern.test(name)) {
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
    <div className="App">
      <header className="header">
        <div className="brand">
          <span className="brand-icon" aria-hidden="true">C</span>
          <div>
            <h1>Collaborative Editor</h1>
            <p>Real-time document workspace</p>
          </div>
        </div>
        <div className="profile">
          <label htmlFor="display-name">Your name</label>
          <input id="display-name" maxLength={32} value={user.name}
            onChange={(e) => setUser({ ...user, name: e.target.value })} />
        </div>
      </header>
      <main className="workspace">
        <div className="document-bar">
          <div>
            <p className="eyebrow">DOCUMENT</p>
            <h2>{documentName}</h2>
          </div>
          <form className="document-form" onSubmit={openDocument}>
            <label className="sr-only" htmlFor="document-name">Document name</label>
            <input id="document-name" value={roomInput} maxLength={64}
              onChange={(e) => setRoomInput(e.target.value)} placeholder="Document name" />
            <button className="secondary-button" type="submit">Open / Create</button>
            <button className="primary-button" type="button" onClick={copyLink}>Copy link</button>
          </form>
        </div>
        {notice && <p className="notice" role="status">{notice}</p>}
        <DocumentRoom key={documentName} documentName={documentName} user={user}
          onPendingChange={setPendingChanges} />
        <p className="workspace-note">Local demo · Use a different document name to create a separate room.</p>
      </main>
    </div>
  );
};

const DocumentRoom = ({ documentName, user, onPendingChange }) => {
  const [connection, setConnection] = useState(null);
  const [status, setStatus] = useState('connecting');
  const [ready, setReady] = useState(false);
  const [synced, setSynced] = useState(false);
  const [unsynced, setUnsynced] = useState(0);
  const [authors, setAuthors] = useState([]);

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
        setAuthors(states.filter((entry) => entry.user && entry.clientId !== document.clientID));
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
    <section className="document-panel" aria-label="Document editor">
      <div className="connection-bar">
        <div className="connection-status" role="status">
          <span className={'status-dot ' + (connected ? 'online' : 'offline')} />
          {statusText}
        </div>
        <span className="presence">
          <span className="avatar" style={{ background: user.color }} title={user.name}>You</span>
          {connected && authors.map(({ clientId, user: author }) => (
            <span className="avatar" key={clientId} style={{ background: author.color }}
              title={author.name}>{String(author.name || 'Guest').slice(0, 2).toUpperCase()}</span>
          ))}
          <span>{connected ? authors.length + 1 : 1} editing</span>
        </span>
      </div>
      {ready && connection ?
        <DocumentEditor connection={connection} user={user} /> :
        <div className="loading" role="status">Waiting for the document server. Start the backend on port 3001.</div>}
    </section>
  );
};

const DocumentEditor = ({ connection, user }) => {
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
      if (!editor) return {};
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

  const styles = [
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
      <div className="toolbar" role="group" aria-label="Text formatting">
        <button type="button" disabled={!formatting?.canUndo} onClick={() => editor.chain().focus().undo().run()}>Undo</button>
        <button type="button" disabled={!formatting?.canRedo} onClick={() => editor.chain().focus().redo().run()}>Redo</button>
        <span className="divider" />
        {styles.map(({ label, key, action }) => (
          <button type="button" key={key} aria-pressed={Boolean(formatting?.[key])}
            className={formatting?.[key] ? 'active' : ''}
            onMouseDown={(e) => e.preventDefault()} onClick={action}>{label}</button>
        ))}
      </div>
      <div className="editor-area">
        <EditorContent editor={editor} />
      </div>
    </>
  );
};

export default App;
