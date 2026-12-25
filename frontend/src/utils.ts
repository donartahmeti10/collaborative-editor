const colors = ['#3366CC', '#BD3464', '#15805A', '#B66A16', '#7447B8', '#1691A6'];
const documentPattern = /^[a-z0-9][a-z0-9-]{0,63}$/;

export const normalizeDocumentName = (value: string) => {
  const name = value.trim().toLowerCase().replace(/\s+/g, '-');
  return documentPattern.test(name) ? name : null;
};

export const documentFromUrl = () => {
  const name = new URLSearchParams(window.location.search).get('doc') || 'team-notes';
  return documentPattern.test(name) ? name : 'team-notes';
};

export const getUser = () => {
  const guest = Math.floor(1000 + Math.random() * 9000);
  return { name: 'Guest ' + guest, color: colors[guest % colors.length] };
};
