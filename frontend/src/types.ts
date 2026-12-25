import type { HocuspocusProvider } from '@hocuspocus/provider';
import type { Doc } from 'yjs';
import type { Role } from './api';

export type User = { name: string; color: string };
export type Author = { clientId: number; user: User };
export type Connection = { document: Doc; provider: HocuspocusProvider };
export type RoomProps = {
  documentName: string;
  token: string;
  role: Role;
  user: User;
  onPendingChange: (pending: boolean) => void;
  onAccessChange: (id: string, writable: boolean | null) => void;
};
export type EditorProps = {
  connection: Connection;
  user: User;
  editable: boolean;
};
export type ToolbarAction = {
  label: string;
  key: 'heading1' | 'heading2' | 'blockquote' | 'bulletList' | 'orderedList' |
    'codeBlock' | 'bold' | 'italic' | 'underline' | 'strike' | 'highlight' | 'red';
  action: () => boolean | void;
};
