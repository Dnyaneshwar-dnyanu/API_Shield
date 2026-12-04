import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ownerApi } from '../../api/ownerApi';
import {
  Layers,
  Plus,
  CheckCircle,
  EyeOff,
  PlusCircle,
  Pencil,
  BarChart3,
} from 'lucide-react';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';
import { notify } from '../../utils/toast';
import { formatPrice } from '../../utils/formatters';

export const OwnerApisPage = () => {
  const [apis, setApis] = useState([]);
  const [loading, setLoading] = useState(true);

  // Add Endpoint Modal state
  const [selectedApiForEndpoint, setSelectedApiForEndpoint] = useState(null);
  const [endpointPath, setEndpointPath] = useState('');
  const [endpointMethod, setEndpointMethod] = useState('GET');
  const [endpointDescription, setEndpointDescription] = useState('');
  const [endpointSaving, setEndpointSaving] = useState(false);

  // Add Plan Modal state
  const [selectedApiForPlan, setSelectedApiForPlan] = useState(null);
  const [planName, setPlanName] = useState('Pro Tier');
  const [planTier, setPlanTier] = useState('PRO');
  const [monthlyPrice, setMonthlyPrice] = useState('49.00');
  const [monthlyQuota, setMonthlyQuota] = useState(50000);
  const [planRps, setPlanRps] = useState(50);
  const [planSaving, setPlanSaving] = useState(false);

  // Edit API Modal state
  const [editingApi, setEditingApi] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    category: 'Developer Tools',
    targetBackendUrl: '',
    description: '',
    versionLabel: '1.0',
  });
  const [editSaving, setEditSaving] = useState(false);

  const fetchApis = () => {
    setLoading(true);
    ownerApi.getMyApis({ page: 0, size: 50 })
      .then((data) => setApis(data.content || []))
      .catch(() => setApis([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchApis();
  }, []);

  const handleTogglePublish = async (api) => {
    try {
      if (api.status === 'PUBLISHED') {
        await ownerApi.unpublishApi(api.id);
        notify.success('API unpublished successfully');
      } else {
        await ownerApi.publishApi(api.id);
        notify.success('API published to marketplace!');
      }
      fetchApis();
    } catch (err) {
      notify.error(err, 'Error updating API status');
    }
  };

  const openEditModal = (api) => {
    setEditingApi(api);
    setEditForm({
      name: api.name || '',
      category: api.category || 'Developer Tools',
      targetBackendUrl: api.targetBackendUrl || api.targetBaseUrl || '',
      description: api.description || '',
      versionLabel: api.versionLabel || api.version || '1.0',
    });
  };

  const handleEditApiSubmit = async (e) => {
    e.preventDefault();
    if (!editingApi) return;
    setEditSaving(true);
    try {
      await ownerApi.updateApi(editingApi.id, {
        name: editForm.name.trim(),
        category: editForm.category,
        targetBackendUrl: editForm.targetBackendUrl.trim(),
        description: editForm.description,
        versionLabel: editForm.versionLabel.trim() || '1.0',
        isPublic: editingApi.isPublic ?? true,
      });
      setEditingApi(null);
      notify.success('API configuration updated successfully!');
      fetchApis();
    } catch (err) {
      notify.error(err, 'Failed to update API');
    } finally {
      setEditSaving(false);
    }
  };

  const handleAddEndpointSubmit = async (e) => {
    e.preventDefault();
    setEndpointSaving(true);
    try {
      await ownerApi.addEndpoint(selectedApiForEndpoint.id, {
        pathPattern: endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`,
        httpMethod: endpointMethod,
        description: endpointDescription || undefined,
      });
      setSelectedApiForEndpoint(null);
      setEndpointPath('');
      setEndpointDescription('');
      notify.success('Endpoint added successfully!');
      fetchApis();
    } catch (err) {
      notify.error(err, 'Failed to add endpoint');
    } finally {
      setEndpointSaving(false);
    }
  };

  const handlePlanTierChange = (tierVal) => {
    setPlanTier(tierVal);
    if (tierVal === 'FREE') {
      setMonthlyPrice('0.00');
      if (planName === 'Pro Tier') setPlanName('Free Tier');
    } else if (monthlyPrice === '0.00') {
      setMonthlyPrice('99.00');
      if (planName === 'Free Tier') setPlanName('Pro Tier');
    }
  };

  const handleAddPlanSubmit = async (e) => {
    e.preventDefault();
    setPlanSaving(true);
    try {
      const effectivePrice = planTier === 'FREE' ? 0 : (parseFloat(monthlyPrice) || 0);
      const priceInCents = Math.round(effectivePrice * 100);
      const resolvedPlanType = planTier === 'FREE' ? 'FREE' : 'PAID';

      await ownerApi.addPlan(selectedApiForPlan.id, {
        name: planName,
        planType: resolvedPlanType,
        tier: resolvedPlanType,
        priceCents: priceInCents,
        monthlyPrice: effectivePrice,
        quotaMonthly: Number(monthlyQuota) || 5000,
        monthlyQuota: Number(monthlyQuota) || 5000,
        rateLimitRps: Number(planRps) || 10,
        billingCycle: 'MONTHLY',
      });
      setSelectedApiForPlan(null);
      notify.success('Pricing plan added successfully!');
      fetchApis();
    } catch (err) {
      notify.error(err, 'Failed to add pricing plan');
    } finally {
      setPlanSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-800 gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">API Portfolio</h1>
          <p className="text-slate-400 text-sm mt-1">
            Configure routes, endpoints, and monetization tiers for your backend services.
          </p>
        </div>
        <Link
          to="/owner/apis/new"
          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-md shadow-indigo-600/30 flex items-center space-x-2 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Register New API</span>
        </Link>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <div className="w-8 h-8 border-3 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
        </div>
      ) : apis.length === 0 ? (
        <div className="text-center py-20 rounded-2xl bg-slate-900 border border-dashed border-slate-800">
          <Layers className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white">No APIs Registered</h3>
          <p className="text-xs text-slate-400 mt-1">
            Register your first service to begin proxying traffic through APIShield.
          </p>
          <Link
            to="/owner/apis/new"
            className="mt-4 inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Register API Now</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {apis.map((api) => {
            const targetUrl = api.targetBackendUrl || api.targetBaseUrl || 'Not configured';
            const versionLabel = api.versionLabel || api.version || '1.0';
            const endpoints = api.endpoints || [];
            const plans = api.plans || [];

            return (
              <div
                key={api.id}
                className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-6"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-xl font-bold text-white">{api.name}</h3>
                      <StatusBadge status={api.status} />
                      <span className="text-xs font-mono text-slate-400">v{versionLabel}</span>
                      {api.category && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          {api.category}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono">
                      <span className="text-indigo-400">/gateway/{api.slug}/**</span>
                      <span className="text-slate-600">•</span>
                      <span className="text-slate-400 break-all">
                        Target: <span className="text-emerald-400">{targetUrl}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => handleTogglePublish(api)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
                        api.status === 'PUBLISHED'
                          ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30 hover:bg-amber-500/20'
                          : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20'
                      }`}
                    >
                      {api.status === 'PUBLISHED' ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Unpublish</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Publish to Catalog</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => openEditModal(api)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center space-x-1.5 transition"
                    >
                      <Pencil className="w-3.5 h-3.5 text-sky-400" />
                      <span>Edit API</span>
                    </button>

                    <Link
                      to={`/owner/analytics?apiId=${encodeURIComponent(api.id)}`}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center space-x-1.5 transition"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-amber-400" />
                      <span>View Analytics</span>
                    </Link>

                    <button
                      onClick={() => setSelectedApiForEndpoint(api)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center space-x-1 transition"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Add Endpoint</span>
                    </button>

                    <button
                      onClick={() => setSelectedApiForPlan(api)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center space-x-1 transition"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Add Plan</span>
                    </button>
                  </div>
                </div>

                {/* Endpoints & Plans Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-800/80">
                  {/* Endpoints preview */}
                  <div className="space-y-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Configured Endpoints ({endpoints.length})
                    </span>
                    <div className="space-y-1.5">
                      {endpoints.length > 0 ? (
                        endpoints.map((ep, i) => (
                          <div key={ep.id || i} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/60 text-xs font-mono flex items-center justify-between text-slate-300">
                            <span>
                              <b className="text-indigo-400 mr-1.5">{ep.httpMethod}</b>
                              {ep.pathPattern}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {ep.active === false ? 'Inactive' : 'Active'}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="text-xs text-slate-500">
                          No endpoints configured yet. Add an endpoint before publishing.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Plans preview */}
                  <div className="space-y-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Pricing Plans ({plans.length})
                    </span>
                    <div className="space-y-1.5">
                      {plans.length > 0 ? (
                        plans.map((p, i) => (
                          <div key={p.id || i} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/60 text-xs flex items-center justify-between text-slate-300">
                            <div>
                              <span className="font-semibold text-white">{p.name}</span>
                              <span className="text-slate-400 ml-2">
                                — {formatPrice(p.priceCents, p.monthlyPrice)}/mo, {Number(p.quotaMonthly || 0).toLocaleString()} req
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-indigo-300">
                              {p.rateLimitRps || 10} RPS
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="text-xs text-slate-500">No pricing plans defined yet.</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit API Modal */}
      {editingApi && (
        <Modal
          isOpen={!!editingApi}
          onClose={() => setEditingApi(null)}
          title={`Edit ${editingApi.name}`}
        >
          <form onSubmit={handleEditApiSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">API Name</label>
              <input
                type="text"
                required
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Target Base URL</label>
              <input
                type="url"
                required
                value={editForm.targetBackendUrl}
                onChange={(e) => setEditForm({ ...editForm, targetBackendUrl: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-emerald-400 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Category</label>
                <select
                  value={editForm.category}
                  onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none"
                >
                  <option value="AI & ML">AI & ML</option>
                  <option value="Finance & Crypto">Finance & Crypto</option>
                  <option value="Weather & Data">Weather & Data</option>
                  <option value="E-Commerce">E-Commerce</option>
                  <option value="Security & Auth">Security & Auth</option>
                  <option value="Developer Tools">Developer Tools</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Version</label>
                <input
                  type="text"
                  value={editForm.versionLabel}
                  onChange={(e) => setEditForm({ ...editForm, versionLabel: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Description</label>
              <textarea
                rows={3}
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="pt-4 flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => setEditingApi(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Add Endpoint Modal */}
      {selectedApiForEndpoint && (
        <Modal
          isOpen={!!selectedApiForEndpoint}
          onClose={() => setSelectedApiForEndpoint(null)}
          title={`Add Endpoint to ${selectedApiForEndpoint.name}`}
        >
          <form onSubmit={handleAddEndpointSubmit} className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Method</label>
                <select
                  value={endpointMethod}
                  onChange={(e) => setEndpointMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none"
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                  <option value="DELETE">DELETE</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-400 mb-1">Path Pattern</label>
                <input
                  type="text"
                  required
                  value={endpointPath}
                  onChange={(e) => setEndpointPath(e.target.value)}
                  placeholder="/posts"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Description (Optional)</label>
              <input
                type="text"
                value={endpointDescription}
                onChange={(e) => setEndpointDescription(e.target.value)}
                placeholder="Retrieve resource list"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none"
              />
            </div>

            <div className="pt-4 flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => setSelectedApiForEndpoint(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={endpointSaving}
                className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                {endpointSaving ? 'Saving...' : 'Add Endpoint'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Add Plan Modal */}
      {selectedApiForPlan && (
        <Modal
          isOpen={!!selectedApiForPlan}
          onClose={() => setSelectedApiForPlan(null)}
          title={`Create Pricing Tier for ${selectedApiForPlan.name}`}
        >
          <form onSubmit={handleAddPlanSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Plan Name</label>
              <input
                type="text"
                required
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="Pro Plan"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Plan Tier</label>
                <select
                  value={planTier}
                  onChange={(e) => handlePlanTierChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none"
                >
                  <option value="FREE">FREE</option>
                  <option value="PRO">PRO</option>
                  <option value="ENTERPRISE">ENTERPRISE</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Monthly Price (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={planTier === 'FREE'}
                  value={planTier === 'FREE' ? '0.00' : monthlyPrice}
                  onChange={(e) => setMonthlyPrice(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Monthly Quota</label>
                <input
                  type="number"
                  min="100"
                  value={monthlyQuota}
                  onChange={(e) => setMonthlyQuota(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Burst RPS Limit</label>
                <input
                  type="number"
                  min="1"
                  value={planRps}
                  onChange={(e) => setPlanRps(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-4 flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => setSelectedApiForPlan(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={planSaving}
                className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                {planSaving ? 'Saving...' : 'Create Plan'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
