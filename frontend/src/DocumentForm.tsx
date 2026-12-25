import type { FormEvent } from 'react';

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCopy: () => void;
};

const DocumentForm = ({ value, onChange, onSubmit, onCopy }: Props) => (
  <form className="flex flex-wrap items-center gap-2" onSubmit={onSubmit}>
    <label className="sr-only" htmlFor="document-name">Document name</label>
    <input className="w-[180px]" id="document-name" value={value} maxLength={64}
      onChange={(e) => onChange(e.target.value)} placeholder="Document name" />
    <button className="secondary-button" type="submit">Create document</button>
    <button className="primary-button" type="button" onClick={onCopy}>Copy link</button>
  </form>
);

export default DocumentForm;
