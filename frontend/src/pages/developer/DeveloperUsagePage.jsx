import React, { useState, useEffect, useMemo } from 'react';
import { analyticsApi } from '../../api/analyticsApi';
import { subscriptionApi } from '../../api/subscriptionApi';
import { catalogApi } from '../../api/catalogApi';
import { Clock, Activity, Gauge, Filter } from 'lucide-react';
import { formatDateTime, getStatusCodeBadgeClass } from '../../utils/formatters';

export const DeveloperUsagePage = () => {
  const [quota, setQuota] = useState(null);
  const [logs, setLogs] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [catalogApis, setCatalogApis] = useState([]);
  const [selectedApiFilter, setSelectedApiFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.allSettled([
      subscriptionApi.getMySubscriptions({ page: 0, size: 50 }),
      catalogApi.listCatalog({ page: 0, size: 50 }),
    ]).then(([subRes, catRes]) => {
      if (subRes.status === 'fulfilled') setSubscriptions(subRes.value.content || []);
      if (catRes.status === 'fulfilled') setCatalogApis(catRes.value.content || []);
    });
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.allSettled([
      analyticsApi.getDeveloperQuota(),
      analyticsApi.getDeveloperLogs({ page, size: 20 }),
    ]).then(([quotaRes, logRes]) => {
      if (quotaRes.status === 'fulfilled') setQuota(quotaRes.value);
      if (logRes.status === 'fulfilled') {
        setLogs(logRes.value.content || []);
        setTotalPages(logRes.value.totalPages || 1);
      }
      setLoading(false);
    });
  }, [page]);

  const apiNameLookup = useMemo(() => {
    const byId = new Map();
    const bySlug = new Map();

    catalogApis.forEach((api) => {
      if (api?.id) byId.set(api.id, api);
      if (api?.slug) bySlug.set(api.slug, api);
    });
    subscriptions.forEach((sub) => {
      if (sub?.apiId && !byId.has(sub.apiId) && (sub.apiName || sub.apiSlug)) {
        byId.set(sub.apiId, { id: sub.apiId, name: sub.apiName, slug: sub.apiSlug });
      }
      if (sub?.apiSlug && !bySlug.has(sub.apiSlug) && sub.apiName) {
        bySlug.set(sub.apiSlug, { id: sub.apiId, name: sub.apiName, slug: sub.apiSlug });
      }
    });

    return { byId, bySlug };
  }, [catalogApis, subscriptions]);

  const resolveApiName = (item) => {
    const match =
      (item.apiId && apiNameLookup.byId.get(item.apiId)) ||
      (item.apiSlug && apiNameLookup.bySlug.get(item.apiSlug));
    return match?.name || item.apiSlug || 'Subscribed API';
  };

  const quotaSummary = useMemo(() => {
    const activeSubs = subscriptions.filter((sub) => sub.status === 'ACTIVE');
    const usageByApi = quota?.usageByApi || {};
    const totalUsed = Number(quota?.currentMonthUsage || 0);

    let finiteQuotaTotal = 0;
    let remainingTotal = 0;
    let hasUnlimited = false;

    activeSubs.forEach((sub) => {
      const catApi = apiNameLookup.byId.get(sub.apiId);
      const matchedPlan = catApi?.plans?.find((p) => p.id === sub.planId);
      const monthlyQuota = sub.quotaMonthly ?? matchedPlan?.quotaMonthly ?? null;

      if (monthlyQuota != null && Number(monthlyQuota) > 0) {
        const cap = Number(monthlyQuota);
        const apiUsed = Number(usageByApi[sub.apiId] ?? (activeSubs.length === 1 ? totalUsed : 0));
        finiteQuotaTotal += cap;
        remainingTotal += Math.max(0, cap - apiUsed);
      } else if (monthlyQuota === 0) {
        hasUnlimited = true;
      }
    });

    return {
      activeCount: activeSubs.length,
      finiteQuotaTotal,
      remainingTotal,
      hasUnlimited,
      totalUsed,
    };
  }, [subscriptions, quota, apiNameLookup]);

  const filterApiOptions = useMemo(() => {
    const seen = new Map();
    subscriptions.forEach((sub) => {
      if (sub.apiId) {
        const apiInfo = apiNameLookup.byId.get(sub.apiId);
        seen.set(sub.apiId, apiInfo?.name || sub.apiName || sub.apiSlug || sub.apiId);
      }
    });
    logs.forEach((item) => {
      if (item.apiId && !seen.has(item.apiId)) {
        seen.set(item.apiId, resolveApiName(item));
      }
    });
    return Array.from(seen.entries()).map(([id, name]) => ({ id, name }));
  }, [subscriptions, logs, apiNameLookup]);

  const filteredLogs = useMemo(() => {
    return logs.filter((item) => {
      if (selectedApiFilter !== 'ALL' && item.apiId !== selectedApiFilter) {
        return false;
      }
      const code = Number(item.statusCode || 0);
      if (statusFilter === '2XX') return code >= 200 && code < 300;
      if (statusFilter === '3XX') return code >= 300 && code < 400;
      if (statusFilter === '429') return code === 429;
      if (statusFilter === '4XX') return code >= 400 && code < 500;
      if (statusFilter === '5XX') return code >= 500;
      return true;
    });
  }, [logs, selectedApiFilter, statusFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="pb-6 border-b border-slate-800">
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Usage & Telemetry</h1>
        <p className="text-slate-400 text-sm mt-1">
          Detailed request audit log and monthly quota consumption across your subscriptions.
        </p>
      </div>

      {/* Quota Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
              Total API Requests
            </span>
            <div className="text-4xl font-extrabold text-white mt-1">
              {quotaSummary.totalUsed.toLocaleString()}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Billing Period: <span className="font-mono text-indigo-300">{quota?.period || 'Current Month'}</span>
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
            <Activity className="w-6 h-6" />
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
              Remaining Monthly Quota
            </span>
            <div className="text-4xl font-extrabold text-emerald-400 mt-1">
              {quotaSummary.activeCount === 0
                ? '—'
                : quotaSummary.finiteQuotaTotal > 0
                ? quotaSummary.remainingTotal.toLocaleString()
                : quotaSummary.hasUnlimited
                ? 'Unlimited'
                : '—'}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {quotaSummary.activeCount === 0
                ? 'No active subscriptions'
                : quotaSummary.finiteQuotaTotal > 0
                ? `Of ${quotaSummary.finiteQuotaTotal.toLocaleString()} allocated requests across ${quotaSummary.activeCount} active plan${quotaSummary.activeCount === 1 ? '' : 's'}${quotaSummary.hasUnlimited ? ' (+ unlimited)' : ''}`
                : `${quotaSummary.activeCount} active subscription${quotaSummary.activeCount === 1 ? '' : 's'}`}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <Gauge className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Logs Table */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <h2 className="text-base font-bold text-white flex items-center space-x-2">
              <Clock className="w-4 h-4 text-sky-400" />
              <span>Request Telemetry Logs</span>
            </h2>
            <span className="text-xs font-mono text-slate-500">
              Page {page + 1} of {totalPages}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center space-x-1.5 text-xs text-slate-400">
              <Filter className="w-3.5 h-3.5" />
              <span>Filter:</span>
            </div>
            <select
              value={selectedApiFilter}
              onChange={(e) => setSelectedApiFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="ALL">All APIs</option>
              {filterApiOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="ALL">All Statuses</option>
              <option value="2XX">2xx Success</option>
              <option value="3XX">3xx Redirect / Cache</option>
              <option value="4XX">4xx Client Error</option>
              <option value="429">429 Rate Limited</option>
              <option value="5XX">5xx Server Error</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-20 flex justify-center">
            <div className="w-8 h-8 border-3 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs">
            {logs.length === 0
              ? 'No telemetry logs recorded yet.'
              : 'No telemetry logs match the selected filters on this page.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="pb-3 font-normal">API</th>
                  <th className="pb-3 font-normal">Method</th>
                  <th className="pb-3 font-normal">Path</th>
                  <th className="pb-3 font-normal">Status</th>
                  <th className="pb-3 font-normal">Latency</th>
                  <th className="pb-3 font-normal">Client IP</th>
                  <th className="pb-3 font-normal">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredLogs.map((item) => (
                  <tr key={item.requestId} className="hover:bg-slate-850/50">
                    <td className="py-3 pr-3 font-sans">
                      <span className="font-semibold text-white block">
                        {resolveApiName(item)}
                      </span>
                      {item.apiSlug && (
                        <span className="text-[11px] font-mono text-slate-500">
                          /{item.apiSlug}
                        </span>
                      )}
                    </td>
                    <td className="py-3 font-bold text-white">{item.httpMethod}</td>
                    <td className="py-3 text-slate-300">{item.endpointPath}</td>
                    <td className="py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${getStatusCodeBadgeClass(item.statusCode)}`}>
                        {item.statusCode}
                      </span>
                    </td>
                    <td className="py-3 text-slate-400">{item.latencyMs}ms</td>
                    <td className="py-3 text-slate-500">{item.clientIp || '127.0.0.1'}</td>
                    <td className="py-3 text-slate-400 whitespace-nowrap">
                      {formatDateTime(item.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 border-t border-slate-800">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="px-3.5 py-1.5 rounded-lg bg-slate-850 text-xs font-medium disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
              className="px-3.5 py-1.5 rounded-lg bg-slate-850 text-xs font-medium disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
