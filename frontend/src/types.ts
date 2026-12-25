import type { HocuspocusProvider } from '@hocuspocus/provider';
import type { Doc } from 'yjs';

export type User = { name: string; color: string };
export type Author = { clientId: number; user: User };
export type Connection = { document: Doc; provider: HocuspocusProvider };
export type RoomProps = {
  documentName: string;
  user: User;
  onPendingChange: (pending: boolean) => void;
};
export type EditorProps = {
  connection: Connection;
  user: User;
};
export type ToolbarAction = {
  label: string;
  key: 'heading1' | 'heading2' | 'blockquote' | 'bulletList' | 'orderedList' |
    'codeBlock' | 'bold' | 'italic' | 'underline' | 'strike' | 'highlight' | 'red';
  action: () => boolean | void;
};
