// Import only the public contact projection of an AIME exchange.
export function providerCard(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Carte AIME invalide.');
  const card = input as Record<string, unknown>;
  if (card.schema !== 'aime.universal-card' || ![1, 2].includes(Number(card.version)) || typeof card.version !== 'number' || card.audience !== 'public' || !card.fields || typeof card.fields !== 'object' || Array.isArray(card.fields)) throw new Error('Choisissez une carte AIME exportée pour le public.');
  const fields = card.fields as Record<string, unknown>;
  function read(key: string, max: number) {
    const field = Object.hasOwn(fields, key) ? fields[key] : null;
    if (!field || typeof field !== 'object' || Array.isArray(field)) return '';
    const {value, visibility} = field as Record<string, unknown>;
    if (visibility !== 'public' || typeof value !== 'string' || value.length > max || Array.from(value).some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) return '';
    return value.trim();
  }
  const name = read('name', 180);
  if (!name) throw new Error('La carte doit contenir un nom public.');
  const role = read('activity', 180);
  const email = read('email', 180);
  const phone = read('phone', 35);
  const raw = read('website', 500);
  let website = '';
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash) website = url.href;
  } catch { /* No usable public URL. */ }
  return {name, role, email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '', phone: /^[\d+().\s-]{3,35}$/.test(phone) ? phone : '', website};
}
