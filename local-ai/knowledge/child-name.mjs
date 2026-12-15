export function sanitizeChildName(value) {
  const name = String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 24) return '';
  if (!/^[\p{L}][\p{L}'’ -]*$/u.test(name)) return '';
  if (name.split(' ').length > 2) return '';
  return name;
}
