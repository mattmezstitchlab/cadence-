import { readFileSync } from 'node:fs';
import { expenseStatements } from './expense-defaults.mjs';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/import-expense-defaults.mjs export.json');
  process.exit(1);
}
const rows = JSON.parse(readFileSync(file, 'utf8'));
process.stdout.write(expenseStatements(rows));
