import { useQuery } from '@tanstack/react-query';
import { BookText, FileText, Languages, Plus, Sparkles, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { fetchDashboard, fetchHealth } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useErrorToast } from '../lib/toast';

export function DashboardPage() {
  const { user } = useAuth();

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    retry: 1,
  });

  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: fetchDashboard,
  });

  useErrorToast(
    dashboardQuery.error,
    'Could not load dashboard',
    'Unable to load your dashboard summary right now.',
  );

  const counts = dashboardQuery.data?.counts ?? { notes: 0, documents: 0 };
  const recentActivity = dashboardQuery.data?.recentActivity ?? [];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-white to-slate-50 p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Welcome back{user ? `, ${user.name}` : ''}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage your personal notes and documents, translate content, and ask grounded AI
              questions with citations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {healthQuery.data && (
              <>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 ring-1 ring-emerald-200/70">
                  API: {healthQuery.data.status}
                </span>
                <span className="rounded-full bg-indigo-50 px-2.5 py-1 font-medium text-indigo-700 ring-1 ring-indigo-200/70">
                  MongoDB: {healthQuery.data.database}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link
            to="/notes?new=1"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            <span>New Note</span>
          </Link>
          <Link
            to="/documents"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            <span>Upload Document</span>
          </Link>
          <Link
            to="/ask"
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-4 py-2 text-sm font-medium text-indigo-800 transition-colors hover:bg-indigo-100/70"
          >
            <Sparkles className="h-4 w-4" />
            <span>Ask AI Agent</span>
          </Link>
          <Link
            to="/translate"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
          >
            <Languages className="h-4 w-4" />
            <span>Translate</span>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          to="/notes"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600">Notes</span>
            <span className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
              <BookText className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-semibold text-slate-900">
            {dashboardQuery.isLoading ? '—' : counts.notes}
          </p>
          <p className="mt-1 text-xs text-slate-500">Click to create, edit, or search notes</p>
        </Link>

        <Link
          to="/documents"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600">Documents</span>
            <span className="rounded-lg bg-indigo-50 p-2 text-indigo-700">
              <FileText className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-semibold text-slate-900">
            {dashboardQuery.isLoading ? '—' : counts.documents}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Click to upload documents or view extracted text
          </p>
        </Link>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">Recent Activity</h2>
        {dashboardQuery.isLoading ? (
          <p className="mt-3 text-sm text-slate-500">Loading recent activity...</p>
        ) : dashboardQuery.isError ? (
          <p className="mt-3 text-sm text-slate-500">Recent activity is unavailable right now.</p>
        ) : recentActivity.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-slate-200 p-6 text-center">
            <p className="text-sm text-slate-600">No notes or documents yet.</p>
            <Link
              to="/notes?new=1"
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 underline underline-offset-4"
            >
              Create your first note
            </Link>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {recentActivity.map((item) => (
              <li key={`${item.type}-${item.id}`} className="py-2.5 first:pt-1 last:pb-1">
                <Link
                  to={
                    item.type === 'note' ? `/notes?id=${item.id}` : `/documents?id=${item.id}`
                  }
                  className="flex items-center justify-between gap-4 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-slate-50"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-medium capitalize ${
                        item.type === 'note'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-indigo-50 text-indigo-700'
                      }`}
                    >
                      {item.type}
                    </span>
                    <span className="truncate text-sm font-medium text-slate-900">
                      {item.title}
                    </span>
                  </div>
                  <span className="shrink-0 text-xs text-slate-500">
                    {new Date(item.updatedAt).toLocaleString()}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
