-- Read-only export from the original Cadence project.
-- Do not run this against the new project. Paste the JSON result into
-- scripts/import-expense-defaults.mjs, or run the SELECT in the SQL editor
-- and save the rows as JSON before generating the INSERT.

select jsonb_agg(
  jsonb_build_object('id', id, 'name', name, 'pattern', pattern, 'position', position)
  order by position
)
from public.expense_defaults;
