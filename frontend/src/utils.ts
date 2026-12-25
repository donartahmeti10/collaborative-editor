const colors = ['#3366CC', '#BD3464', '#15805A', '#B66A16', '#7447B8', '#1691A6'];
export const normalizeDocumentName = (value: string) => {
  const name = value.trim().replace(/\s+/g, ' ');
  return name && name.length <= 64 ? name : null;
};

export const documentFromUrl = () => {
  return new URLSearchParams(window.location.search).get('doc') || '';
};

export const getUser = () => {
  const guest = Math.floor(1000 + Math.random() * 9000);
  return { name: 'Guest ' + guest, color: colors[guest % colors.length] };
};
