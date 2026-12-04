import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { subscriptionApi } from '../../api/subscriptionApi';
import { catalogApi } from '../../api/catalogApi';
import { analyticsApi } from '../../api/analyticsApi';
import { paymentApi } from '../../api/paymentApi';
import { useAuth } from '../../context/AuthContext';
import {
  CreditCard,
  Trash2,
  AlertCircle,
  Terminal,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';
import { notify } from '../../utils/toast';
import { formatDate, formatPrice } from '../../utils/formatters';

export const SubscriptionsPage = () => {
  const { user } = useAuth();
  const [subscriptions, setSubscriptions] = useState([]);
  const [usageByApi, setUsageByApi] = useState({});
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState(null);
  const [payingSubId, setPayingSubId] = useState(null);
  const [expandedIds, setExpandedIds] = useState({});
  const [copiedText, setCopiedText] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchSubscriptions = async () => {
    setLoading(true);
    try {
      const [subRes, catalogRes, quotaRes] = await Promise.allSettled([
        subscriptionApi.getMySubscriptions({ page: 0, size: 50 }),
        catalogApi.listCatalog({ page: 0, size: 50 }),
        analyticsApi.getDeveloperQuota(),
      ]);

      const rawSubs = subRes.status === 'fulfilled' ? (subRes.value.content || []) : [];
      const catalogList = catalogRes.status === 'fulfilled' ? (catalogRes.value.content || []) : [];
      if (quotaRes.status === 'fulfilled' && quotaRes.value?.usageByApi) {
        setUsageByApi(quotaRes.value.usageByApi);
      }

      // Build fallback lookup map from catalog for any subscription lacking enriched names
      const apiById = {};
      catalogList.forEach((api) => {
        apiById[api.id] = api;
      });

      const missingDetails = rawSubs
        .filter((s) => (!s.apiName || !s.planName || s.quotaMonthly == null) && apiById[s.apiId]?.slug)
        .map((s) => apiById[s.apiId].slug);

      const uniqueSlugs = [...new Set(missingDetails)];
      const detailsBySlug = {};
      if (uniqueSlugs.length > 0) {
        const detailResults = await Promise.allSettled(
          uniqueSlugs.map((slug) => catalogApi.getCatalogDetail(slug))
        );
        detailResults.forEach((res, idx) => {
          if (res.status === 'fulfilled' && res.value) {
            detailsBySlug[uniqueSlugs[idx]] = res.value;
          }
        });
      }

      const enriched = rawSubs.map((sub) => {
        const catApi = apiById[sub.apiId];
        const detail = catApi?.slug ? detailsBySlug[catApi.slug] : null;
        const matchedPlan = detail?.plans?.find((p) => p.id === sub.planId);

        return {
          ...sub,
          apiName: sub.apiName || detail?.name || catApi?.name || 'Registered API',
          apiSlug: sub.apiSlug || detail?.slug || catApi?.slug || '',
          planName: sub.planName || matchedPlan?.name || (sub.priceCents === 0 ? 'Free Tier' : 'Subscription Plan'),
          planType: sub.planType || matchedPlan?.planType || 'PLAN',
          priceCents: sub.priceCents ?? matchedPlan?.priceCents ?? 0,
          monthlyPrice: sub.monthlyPrice ?? matchedPlan?.monthlyPrice ?? 0,
          quotaMonthly: sub.quotaMonthly ?? matchedPlan?.quotaMonthly ?? null,
          rateLimitRps: sub.rateLimitRps ?? matchedPlan?.rateLimitRps ?? null,
        };
      });

      setSubscriptions(enriched);
    } catch {
      setSubscriptions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubscriptions();
  }, []);

  const handleCompletePayment = async (sub) => {
    setPayingSubId(sub.id);
    setActionError(null);
    try {
      notify.info('Initiating Razorpay checkout order...');
      const order = await paymentApi.createOrder({
        subscriptionId: sub.id,
      });

      const options = {
        key: order.keyId,
        amount: order.amountCents,
        currency: order.currency || 'INR',
        name: 'APIShield Platform',
        description: `Subscription: ${sub.apiName || 'API'} (${sub.planName || ''})`,
        order_id: order.orderId,
        handler: async (response) => {
          try {
            notify.info('Verifying payment signature...');
            await paymentApi.verifyPayment({
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });
            notify.success('Payment verified! Subscription activated.');
            fetchSubscriptions();
          } catch (err) {
            const msg = err.response?.data?.detail || 'Payment verification failed';
            setActionError(msg);
            notify.error(err, 'Payment verification failed');
          } finally {
            setPayingSubId(null);
          }
        },
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.phone || user?.contact || '',
        },
        config: {
          display: {
            blocks: {
              upi: {
                name: 'Pay using UPI / QR',
                instruments: [{ method: 'upi', flows: ['qr', 'intent'] }],
              },
              other: {
                name: 'Cards, Netbanking & Wallets',
                instruments: [
                  { method: 'card' },
                  { method: 'netbanking' },
                  { method: 'wallet' },
                  { method: 'paylater' },
                ],
              },
            },
            sequence: ['block.upi', 'block.other'],
            hide: [{ method: 'upi', flows: ['collect'] }],
            preferences: { show_default_blocks: true },
          },
        },
        theme: { color: '#6366f1' },
        modal: {
          ondismiss: () => {
            setPayingSubId(null);
            notify.warning('Payment was cancelled. Subscription remains pending.');
          },
        },
      };

      if (window.Razorpay) {
        const rzp = new window.Razorpay(options);
        rzp.on('payment.failed', function (resp) {
          setPayingSubId(null);
          notify.error(resp.error.description || 'Payment failed');
        });
        rzp.open();
      } else {
        setPayingSubId(null);
        notify.error('Razorpay Checkout SDK not loaded. Please refresh the page.');
      }
    } catch (err) {
      const msg = err.response?.data?.detail || err.message || 'Failed to start payment';
      setActionError(msg);
      notify.error(err, 'Failed to start payment');
      setPayingSubId(null);
    }
  };

  const confirmCancelSubscription = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await subscriptionApi.cancelSubscription(cancelTarget.id);
      notify.success(`Cancelled subscription to ${cancelTarget.apiName}`);
      setCancelTarget(null);
      fetchSubscriptions();
    } catch (err) {
      const msg = err.response?.data?.detail || 'Failed to cancel subscription';
      setActionError(msg);
      notify.error(err, 'Failed to cancel subscription');
    } finally {
      setCancelling(false);
    }
  };

  const handleCopy = (val) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    setCopiedText(val);
    notify.success('Copied ID to clipboard');
    setTimeout(() => setCopiedText(''), 1800);
  };

  const toggleDetails = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-800 gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">My Subscriptions</h1>
          <p className="text-slate-400 text-sm mt-1">
            Review your subscribed APIs, plan quotas, gateway endpoints, and billing status.
          </p>
        </div>
        <Link
          to="/marketplace"
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition self-start sm:self-auto"
        >
          Browse Marketplace
        </Link>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {loading ? (
        <div className="py-20 flex justify-center">
          <div className="w-8 h-8 border-3 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
        </div>
      ) : subscriptions.length === 0 ? (
        <div className="text-center py-20 rounded-2xl bg-slate-900 border border-dashed border-slate-800">
          <CreditCard className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white">No Active Subscriptions</h3>
          <p className="text-xs text-slate-400 mt-1">Browse the API Marketplace to subscribe to plans.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {subscriptions.map((sub) => {
            const quota = sub.quotaMonthly ? Number(sub.quotaMonthly) : null;
            const used = Number(usageByApi[sub.apiId] || 0);
            const usagePct = quota && quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0;
            const isExpanded = !!expandedIds[sub.id];
            const priceLabel = `${formatPrice(sub.priceCents, sub.monthlyPrice)}/mo`;

            return (
              <div
                key={sub.id}
                className="p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between space-y-5 hover:border-slate-700 transition"
              >
                <div className="space-y-4">
                  {/* Top Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {sub.apiSlug ? (
                        <Link
                          to={`/marketplace/${sub.apiSlug}`}
                          className="text-lg font-bold text-white hover:text-indigo-400 transition inline-flex items-center space-x-1.5 group"
                        >
                          <span className="truncate">{sub.apiName}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-indigo-400 flex-shrink-0" />
                        </Link>
                      ) : (
                        <h3 className="text-lg font-bold text-white truncate">{sub.apiName}</h3>
                      )}

                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                          {sub.planName} • {priceLabel}
                        </span>
                      </div>
                    </div>
                    <StatusBadge status={sub.status} />
                  </div>

                  {/* Gateway Base Path */}
                  {sub.apiSlug && (
                    <div className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800/80 text-xs font-mono text-emerald-400 truncate">
                      /gateway/{sub.apiSlug}/**
                    </div>
                  )}

                  {/* Quota Progress & Metadata */}
                  <div className="pt-2 space-y-3 text-xs">
                    <div>
                      <div className="flex justify-between mb-1.5">
                        <span className="text-slate-400">Monthly Quota</span>
                        <span className="font-mono font-semibold text-white">
                          {quota
                            ? `${used.toLocaleString()} / ${quota.toLocaleString()} used`
                            : 'Unlimited'}
                        </span>
                      </div>
                      {quota && (
                        <div className="w-full h-2 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              usagePct >= 90
                                ? 'bg-rose-500'
                                : usagePct >= 70
                                ? 'bg-amber-500'
                                : 'bg-indigo-500'
                            }`}
                            style={{ width: `${usagePct}%` }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex justify-between text-slate-400">
                      <span>Subscribed On</span>
                      <span className="text-slate-300">{formatDate(sub.createdAt)}</span>
                    </div>

                    {sub.rateLimitRps && (
                      <div className="flex justify-between text-slate-400">
                        <span>Burst Limit</span>
                        <span className="font-mono text-slate-300">{sub.rateLimitRps} req/sec</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions & Technical Footer */}
                <div className="space-y-3 pt-3 border-t border-slate-800/80">
                  {sub.status === 'PENDING' && (
                    <div className="space-y-2">
                      <button
                        onClick={() => handleCompletePayment(sub)}
                        disabled={payingSubId === sub.id}
                        className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md flex items-center justify-center space-x-1.5 transition disabled:opacity-50"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>{payingSubId === sub.id ? 'Processing...' : 'Complete Payment (Razorpay)'}</span>
                      </button>
                      <button
                        onClick={() => setCancelTarget(sub)}
                        className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
                      >
                        Cancel Subscription
                      </button>
                    </div>
                  )}

                  {sub.status === 'ACTIVE' && (
                    <div className="flex items-center gap-2">
                      <Link
                        to={sub.apiSlug ? `/dev/playground?api=${encodeURIComponent(sub.apiSlug)}` : '/dev/playground'}
                        className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center space-x-1.5 transition shadow-sm"
                      >
                        <Terminal className="w-3.5 h-3.5" />
                        <span>Test in Playground</span>
                      </Link>
                      <button
                        onClick={() => setCancelTarget(sub)}
                        className="py-2 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold border border-rose-500/30 flex items-center justify-center space-x-1 transition"
                        title="Cancel Subscription"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  )}

                  {/* Collapsible Technical IDs */}
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleDetails(sub.id)}
                      className="w-full flex items-center justify-between text-[11px] text-slate-500 hover:text-slate-300 transition pt-1"
                    >
                      <span>Details</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>

                    {isExpanded && (
                      <div className="mt-2 p-2.5 rounded-lg bg-slate-950 border border-slate-800/80 space-y-1.5 text-[11px] font-mono text-slate-400">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Sub ID:</span>
                          <div className="flex items-center space-x-1.5 min-w-0">
                            <span className="truncate">{sub.id}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(sub.id)}
                              className="text-slate-400 hover:text-white flex-shrink-0"
                              title="Copy Subscription ID"
                            >
                              {copiedText === sub.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Plan ID:</span>
                          <div className="flex items-center space-x-1.5 min-w-0">
                            <span className="truncate">{sub.planId}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(sub.planId)}
                              className="text-slate-400 hover:text-white flex-shrink-0"
                              title="Copy Plan ID"
                            >
                              {copiedText === sub.planId ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Modal for Cancellation */}
      <Modal
        isOpen={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        title="Cancel Subscription"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-300">
            Are you sure you want to cancel your subscription to{' '}
            <span className="font-bold text-white">{cancelTarget?.apiName}</span> (
            <span className="text-indigo-300">{cancelTarget?.planName}</span>)? Any API keys linked to this subscription will be revoked immediately.
          </p>
          <div className="flex justify-end space-x-3 pt-2">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
            >
              Keep Subscription
            </button>
            <button
              type="button"
              disabled={cancelling}
              onClick={confirmCancelSubscription}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
