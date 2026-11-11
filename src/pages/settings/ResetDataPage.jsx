import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Download, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, ListSkeleton } from '../../components/common/States';
import { Field, Input } from '../../components/forms/Field';
import { resetService } from '../../services/resetService';
import { getErrorMessage } from '../../utils/apiError';
import { formatNumber } from '../../utils/format';

/** Reset Everything: pick exactly what to clear, see the row counts, back up, then confirm twice. */
export function ResetDataPage() {
  const queryClient = useQueryClient();
  const options = useQuery({ queryKey: ['admin', 'reset'], queryFn: resetService.options });
  const [selected, setSelected] = useState([]);
  const [backupId, setBackupId] = useState(null);
  const [skipBackup, setSkipBackup] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [password, setPassword] = useState('');
  const [result, setResult] = useState(null);

  const preview = useQuery({
    queryKey: ['admin', 'reset', 'preview', [...selected].sort()],
    queryFn: () => resetService.preview(selected),
    enabled: selected.length > 0,
  });

  const backup = useMutation({
    mutationFn: () => resetService.backup(selected),
    onSuccess: (id) => {
      setBackupId(id);
      toast.success('Backup downloaded');
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const reset = useMutation({
    mutationFn: () =>
      resetService.reset({
        scopes: selected,
        phrase,
        password,
        ...(backupId ? { backupId } : { skipBackup: true }),
      }),
    onSuccess: (data) => {
      setResult(data);
      setConfirming(false);
      setSelected([]);
      setBackupId(null);
      setSkipBackup(false);
      setPhrase('');
      setPassword('');
      queryClient.invalidateQueries();
      toast.success('Selected data has been reset');
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  if (options.isPending) return <ListSkeleton rows={4} />;
  if (options.isError)
    {return <ErrorState error={options.error} onRetry={() => options.refetch()} />;}

  const { scopes, kept, phrase: requiredPhrase } = options.data;
  const byId = Object.fromEntries(scopes.map((s) => [s.id, s]));

  function change(next) {
    setSelected(next);
    // A backup only covers the data it was made for.
    setBackupId(null);
    setSkipBackup(false);
    setResult(null);
  }

  function toggle(id) {
    if (selected.includes(id)) {
      // Unticking a group also unticks the groups that need it.
      change(selected.filter((s) => s !== id && !byId[s].requires.includes(id)));
    } else {
      change([...new Set([...selected, id, ...byId[id].requires])]);
    }
  }

  const ready = selected.length > 0 && (backupId || skipBackup);
  const canConfirm = phrase === requiredPhrase && password.length > 0;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Reset data" subtitle="Admin only. Clears only what you tick below." />

      <div
        role="alert"
        className="flex gap-3 rounded-xl bg-red-50 p-4 text-red-900 ring-1 ring-red-200"
      >
        <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
        <p className="text-sm">
          <span className="font-semibold">This cannot be undone.</span> Cleared records are gone for
          good unless you restore them from a backup. Download a backup first.
        </p>
      </div>

      <Card className="p-4">
        <h2 className="font-semibold">1. Choose what to clear</h2>
        <ul className="mt-3 space-y-2">
          {scopes.map((scope) => (
            <li key={scope.id}>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg p-2 hover:bg-slate-50">
                <input
                  type="checkbox"
                  className="mt-1 size-4"
                  checked={selected.includes(scope.id)}
                  onChange={() => toggle(scope.id)}
                />
                <span>
                  <span className="block font-medium">{scope.label}</span>
                  <span className="block text-sm text-slate-500">{scope.description}</span>
                  {scope.requires.length > 0 && (
                    <span className="block text-xs text-slate-500">
                      Also clears {scope.requires.map((r) => byId[r].label).join(' and ')}.
                    </span>
                  )}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            <span className="font-semibold">Always kept:</span> {kept.join('; ')}.
          </p>
        </div>
      </Card>

      {selected.length > 0 && (
        <Card className="p-4">
          <h2 className="font-semibold">2. What will be removed</h2>
          {preview.isPending && <p className="mt-2 text-sm text-slate-500">Counting…</p>}
          {preview.isError && (
            <p className="mt-2 text-sm text-red-600">{getErrorMessage(preview.error)}</p>
          )}
          {preview.data && (
            <>
              <table className="mt-3 w-full text-sm">
                <tbody className="divide-y divide-slate-100">
                  {preview.data.scopes.flatMap((s) =>
                    s.tables.map((t) => (
                      <tr key={t.table}>
                        <td className="py-1.5 text-slate-600">
                          {s.label} · {t.table.replaceAll('_', ' ')}
                        </td>
                        <td className="tabular py-1.5 text-right font-semibold">
                          {formatNumber(t.rows)}
                        </td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
              <p className="mt-3 text-sm font-semibold">
                {formatNumber(preview.data.totalRows)} records in total
              </p>
              {preview.data.stockRowsSetToZero > 0 && (
                <p className="mt-1 text-sm text-amber-700">
                  Stock on hand of {formatNumber(preview.data.stockRowsSetToZero)} product-branch
                  rows will become 0.
                </p>
              )}
            </>
          )}
        </Card>
      )}

      {selected.length > 0 && (
        <Card className="p-4">
          <h2 className="font-semibold">3. Back up first</h2>
          <p className="mt-1 text-sm text-slate-500">
            Downloads a file with every record listed above.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant="secondary" loading={backup.isPending} onClick={() => backup.mutate()}>
              <Download className="size-4" aria-hidden />
              {backupId ? 'Download again' : 'Download backup'}
            </Button>
            {backupId && <span className="text-sm text-emerald-700">Backup saved ✓</span>}
          </div>
          {!backupId && (
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                className="size-4"
                checked={skipBackup}
                onChange={(e) => setSkipBackup(e.target.checked)}
              />
              Continue without a backup
            </label>
          )}
        </Card>
      )}

      {result && (
        <Card className="p-4 text-sm text-emerald-800">
          <p className="font-semibold">Reset complete.</p>
          <p className="mt-1">
            {formatNumber(Object.values(result.removed).reduce((a, b) => a + b, 0))} records removed
            {result.backedUp ? ' (backup was made)' : ''}. It is recorded in the audit trail.
          </p>
        </Card>
      )}

      <Button variant="danger" disabled={!ready} onClick={() => setConfirming(true)}>
        Reset selected data…
      </Button>

      <ConfirmDialog
        open={confirming}
        title="Final confirmation"
        confirmLabel="Reset now"
        loading={reset.isPending}
        onConfirm={() => canConfirm && reset.mutate()}
        onClose={() => setConfirming(false)}
      >
        <p className="text-slate-600">
          You are about to permanently clear:{' '}
          <span className="font-semibold">{selected.map((s) => byId[s]?.label).join(', ')}</span>.
        </p>
        <div className="mt-3 space-y-3">
          <Field label={`Type ${requiredPhrase} to confirm`}>
            {(aria) => (
              <Input
                {...aria}
                value={phrase}
                autoComplete="off"
                onChange={(e) => setPhrase(e.target.value)}
              />
            )}
          </Field>
          <Field label="Your password">
            {(aria) => (
              <Input
                {...aria}
                type="password"
                value={password}
                autoComplete="current-password"
                onChange={(e) => setPassword(e.target.value)}
              />
            )}
          </Field>
        </div>
      </ConfirmDialog>
    </div>
  );
}
