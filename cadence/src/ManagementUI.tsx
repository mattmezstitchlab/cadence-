import { useState } from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle, Check, ChevronDown, Download, FilePlus2, LoaderCircle, Plus, X } from 'lucide-react';
import { ConfirmDelete, Dialog, IconButton } from './ui';
import { errText, request, updateList } from './model';
import type { Plan, Commit } from './model';
import type { Doc, Audit } from './management';
import { openFile, readable, when } from './management';
export function Tabs({
  names,
  active,
  select,
}: {
  names: string[];
  active: number;
  select: (i: number) => void;
}) {
  return (
    <div className="m-tabs">
      {names.map((name, i) => (
        <button key={name} type="button" aria-pressed={i === active} onClick={() => select(i)}>
          {name}
        </button>
      ))}
    </div>
  );
}
export function Drawer({
  title,
  children,
  close,
  error,
  save,
  disabled,
  saving,
  remove,
  primary = 'Enregistrer',
  wide = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  error?: string;
  save?: () => void;
  disabled?: boolean;
  saving?: boolean;
  remove?: () => void;
  primary?: string;
  wide?: boolean;
}) {
  return (
    <Dialog
      title={title}
      close={() => {
        if (!saving) close();
      }}
      wide={wide}
      error={error}
    >
      <form
        className="m-drawer"
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled && !saving) save?.();
        }}
      >
        {children}
        <div className="dialog-actions">
          {remove && (
            <div className="mr-auto">
              <ConfirmDelete label="Supprimer" remove={remove} disabled={!!saving} />
            </div>
          )}
          <button className="btn subtle" type="button" disabled={saving} onClick={close}>
            {save ? 'Annuler' : 'Fermer'}
          </button>
          {save && (
            <button className="btn primary" type="submit" disabled={saving || disabled}>
              {saving && <LoaderCircle className="spin" size={16} />}
              {primary}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
export function Field({
  label,
  value,
  onChange,
  type = 'text',
  max = 140,
  required = false,
  placeholder,
  disabled = false,
}: {
  label: string;
  value?: string;
  onChange: (v: string) => void;
  type?: string;
  max?: number;
  required?: boolean;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <label>
      {label}
      {type === 'area' ? (
        <textarea
          rows={3}
          maxLength={max === 140 ? 1600 : max}
          value={value || ''}
          required={required}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          type={type}
          min={type === 'number' ? 0 : undefined}
          step={type === 'number' ? 0.01 : undefined}
          autoComplete={type === 'password' ? 'off' : undefined}
          value={value || ''}
          disabled={disabled}
          maxLength={max}
          required={required}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}
export function Amount({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min="0"
        max="1000000000"
        step="0.01"
        value={value ?? ''}
        required={required}
        placeholder="0,00"
        onChange={(e) => onChange(e.target.value === '' ? null : +e.target.value)}
      />
    </label>
  );
}
export function Choices({
  label,
  value,
  choices,
  onChange,
  empty,
  disabled = false,
}: {
  label: string;
  value: string;
  choices: (string | { id: string; name: string })[];
  onChange: (v: string) => void;
  empty?: string;
  disabled?: boolean;
}) {
  return (
    <label>
      {label}
      <select aria-label={label} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)}>
        {empty !== undefined && <option value="">{empty}</option>}
        {choices.map((o) =>
          typeof o === 'string' ? (
            <option key={o}>{o}</option>
          ) : (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ),
        )}
      </select>
    </label>
  );
}
export function History({ entries }: { entries: Audit[] }) {
  return (
    <div className="histories">
      {[...entries].reverse().map((h) => (
        <div key={h.id}>
          <small>
            {when(h.at)} · {h.author}
          </small>
          <b>{h.kind}</b>
          <p>{h.message}</p>
        </div>
      ))}
      {!entries.length && <p className="form-note">Aucune modification enregistrée.</p>}
    </div>
  );
}
export function Files({
  plan,
  files,
  setFiles,
  day = false,
  setBusy,
}: {
  plan: Plan;
  files: Doc[];
  setFiles: (f: Doc[]) => void;
  day?: boolean;
  setBusy: (b: boolean) => void;
}) {
  const [error, setError] = useState('');
  const [busy, local] = useState(false);
  async function wrap(fn: () => Promise<void>) {
    setError('');
    local(true);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : errText(e));
    } finally {
      setBusy(false);
      local(false);
    }
  }
  async function add(file: File) {
    if (!file.size || file.size > 3000000) throw new Error('Choisissez un fichier non vide de 3 Mo maximum.');
    const base64 = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1]);
      r.onerror = () => reject(new Error('Fichier illisible.'));
      r.readAsDataURL(file);
    });
    const ref = await request<Doc>('documents', 'POST', {
      eventId: plan.id,
      base64,
      name: file.name,
      type: file.type,
    });
    setFiles([...files, ref]);
  }
  return (
    <div className="m-files">
      <div className="m-head">
        <b>Pièces jointes</b>
        <label className="btn slim file-pick">
          {busy ? <LoaderCircle size={15} className="spin" /> : <FilePlus2 size={16} />}Joindre
          <input
            disabled={busy}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void wrap(() => add(f));
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <p className="form-note">
        PDF, image ou texte · 3 Mo maximum.
        {day ? ' Réservez le pack aux documents opérationnels sans données sensibles.' : ''}
      </p>
      {error && <div className="error-box">{error}</div>}
      {files.map((f) => (
        <section key={f.id}>
          <div className="m-head">
            <button
              type="button"
              className="file-name"
              disabled={busy}
              onClick={() =>
                void wrap(async () => {
                  const { base64 } = await request<{ base64: string }>(`documents?eventId=${plan.id}&id=${f.id}`);
                  openFile(f, base64);
                })
              }
            >
              <Download size={15} />
              {f.name} · {readable(f.size)}
            </button>
            <IconButton label="Retirer le fichier" onClick={() => setFiles(files.filter((x) => x.id !== f.id))}>
              <X size={15} />
            </IconButton>
          </div>
          <Choices
            label="Type de document"
            value={f.kind}
            choices={['Contrat', 'Devis', 'Facture', 'Assurance', 'Plan', 'Consignes', 'Autre']}
            onChange={(kind) => setFiles(updateList(files, { ...f, kind, essential: false }))}
          />
          {day && ['Plan', 'Consignes', 'Autre'].includes(f.kind) && (
            <label className="check-label">
              <input
                type="checkbox"
                checked={f.essential}
                onChange={(e) => setFiles(updateList(files, { ...f, essential: e.target.checked }))}
              />
              Nécessaire le jour J
            </label>
          )}
        </section>
      ))}
    </div>
  );
}
export type Warning = { id: string; message: string; owner?: string; go?: () => void };
export function Alerts({
  alerts,
  plan,
  commit,
  saving,
}: {
  alerts: Warning[];
  plan: Plan;
  commit: Commit;
  saving: boolean;
}) {
  const [alert, choose] = useState<Warning>();
  const [name, setName] = useState('');
  if (!alerts.length) return null;
  return (
    <details className="m-alerts">
      <summary>
        <AlertTriangle size={16} />
        {alerts.length} alerte{alerts.length > 1 ? 's' : ''} à vérifier <span>{alerts[0].message}</span>
        <ChevronDown size={16} />
      </summary>
      {alerts.map((a) => {
        const owner = plan.book.assignments.find((v) => v.id === a.id)?.name ?? a.owner ?? '';
        return (
          <div className="m-head" key={a.id}>
            {a.go ? (
              <button type="button" onClick={a.go}>
                {a.message}
              </button>
            ) : (
              <span>{a.message}</span>
            )}
            <button
              className="tag-btn"
              onClick={() => {
                choose(a);
                setName(owner);
              }}
            >
              {owner || (
                <>
                  <Plus size={13} />
                  Assigner
                </>
              )}
            </button>
          </div>
        );
      })}
      {alert && (
        <Drawer
          title="Assigner l’alerte"
          close={() => choose(undefined)}
          saving={saving}
          save={async () => {
            if (
              await commit(
                {
                  ...plan,
                  book: {
                    ...plan.book,
                    assignments: updateList(plan.book.assignments, { id: alert.id, name: name.trim() }),
                  },
                },
                'Responsable enregistré',
              )
            )
              choose(undefined);
          }}
        >
          <div className="form-body">
            <p>{alert.message}</p>
            <Field label="Responsable du suivi" value={name} onChange={setName} />
          </div>
        </Drawer>
      )}
    </details>
  );
}
export function Pill({
  children,
  ok = false,
  warn = false,
}: {
  children: ReactNode;
  ok?: boolean;
  warn?: boolean;
}) {
  return (
    <span className={'m-pill' + (ok ? ' ok' : warn ? ' warn' : '')}>
      {ok && <Check size={12} />}
      {children}
    </span>
  );
}
