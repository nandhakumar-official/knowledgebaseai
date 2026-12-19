import { AlertTriangle, Mail, Shield, Trash2, User as UserIcon } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, useDeleteAccount } from '../lib/auth';
import { formatFriendlyError, useToast } from '../lib/toast';

export function AccountPage() {
  const { user } = useAuth();
  const deleteAccountMutation = useDeleteAccount();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  async function handleDeleteAccount(e: FormEvent) {
    e.preventDefault();
    if (confirmText.trim().toUpperCase() !== 'DELETE') return;
    try {
      await deleteAccountMutation.mutateAsync();
      showToast({
        type: 'success',
        title: 'Account deleted',
        message: 'Your account and saved data have been permanently deleted.',
      });
      navigate('/login', { replace: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Could not delete account',
        message: formatFriendlyError(err),
      });
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Account Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Manage your profile details and account lifecycle.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-4">
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="h-14 w-14 rounded-full border border-slate-200 object-cover dark:border-slate-700"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 text-lg font-semibold text-white dark:bg-indigo-600">
              {user?.name?.slice(0, 1).toUpperCase() ?? 'U'}
            </div>
          )}

          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{user?.name}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">{user?.email}</p>
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 text-sm dark:border-slate-800 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <UserIcon className="h-3.5 w-3.5" />
              <span>Account Name</span>
            </dt>
            <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">{user?.name}</dd>
          </div>

          <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Mail className="h-3.5 w-3.5" />
              <span>Email</span>
            </dt>
            <dd className="mt-1 truncate font-medium text-slate-900 dark:text-slate-100">
              {user?.email}
            </dd>
          </div>

          <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Shield className="h-3.5 w-3.5" />
              <span>Sign-In Method</span>
            </dt>
            <dd className="mt-1 font-medium capitalize text-slate-900 dark:text-slate-100">
              {user?.authProvider}
            </dd>
          </div>
        </dl>
      </div>

      <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-6 shadow-xs dark:border-rose-900/70 dark:bg-rose-950/25">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
          <div className="flex-1">
            <h2 className="text-base font-semibold text-rose-900 dark:text-rose-200">
              Danger Zone — Delete Account
            </h2>
            <p className="mt-1 text-sm text-rose-800/90 dark:text-rose-300/80">
              Permanently delete your account along with all saved notes, uploaded documents, and
              indexed vector chunks. This action cannot be undone.
            </p>

            {!confirmOpen ? (
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/60"
              >
                <Trash2 className="h-4 w-4" />
                <span>Delete My Account</span>
              </button>
            ) : (
              <form
                onSubmit={handleDeleteAccount}
                className="mt-4 space-y-3 rounded-xl bg-white p-4 dark:bg-slate-900"
              >
                <label
                  htmlFor="confirm-delete-account"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Type <span className="font-bold text-rose-700 dark:text-rose-400">DELETE</span>{' '}
                  to permanently confirm account removal:
                </label>
                <input
                  id="confirm-delete-account"
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="Type DELETE"
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={
                      confirmText.trim().toUpperCase() !== 'DELETE' ||
                      deleteAccountMutation.isPending
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>
                      {deleteAccountMutation.isPending
                        ? 'Deleting Account...'
                        : 'Permanently Delete Account'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmOpen(false);
                      setConfirmText('');
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
