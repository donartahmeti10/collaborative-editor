import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';
import DocumentForm from './DocumentForm';

test('opens the selected document and copies its link', async () => {
  const onSubmit = vi.fn();
  const onCopy = vi.fn();
  const Controls = () => {
    const [name, setName] = useState('');
    return <DocumentForm value={name} onChange={setName}
      onSubmit={(e) => { e.preventDefault(); onSubmit(name); }} onCopy={onCopy} />;
  };

  const user = userEvent.setup();
  render(<Controls />);
  await user.type(screen.getByLabelText('Document name'), 'team-notes');
  await user.click(screen.getByRole('button', { name: 'Create document' }));
  expect(onSubmit).toHaveBeenCalledWith('team-notes');
  await user.click(screen.getByRole('button', { name: 'Copy link' }));
  expect(onCopy).toHaveBeenCalledOnce();
});
