const idOk = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value);

export function expenseStatements(rows) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('Export vide : aucune catégorie à reprendre.');
  const seen = new Set();
  const positions = new Set();
  const values = rows.map((row, index) => {
    if (!row || !idOk(row.id) || typeof row.name !== 'string' || !row.name.trim() || row.name.length > 80)
      throw new Error(`Ligne ${index + 1} : id ou nom invalide.`);
    if (row.pattern !== null && typeof row.pattern !== 'string')
      throw new Error(`Ligne ${index + 1} : pattern manquant.`);
    if (!Number.isInteger(row.position) || row.position < 1) throw new Error(`Ligne ${index + 1} : position invalide.`);
    if (seen.has(row.id) || positions.has(row.position)) throw new Error(`Ligne ${index + 1} : doublon.`);
    seen.add(row.id);
    positions.add(row.position);
    const pattern = row.pattern === null ? 'null' : `'${row.pattern.replaceAll("'", "''")}'`;
    const name = row.name.trim().replaceAll("'", "''");
    return `  ('${row.id}', '${name}', ${pattern}, ${row.position})`;
  });
  return (
    'insert into public.expense_defaults (id, name, pattern, position) values\n' +
    values.join(',\n') +
    ';\n'
  );
}
