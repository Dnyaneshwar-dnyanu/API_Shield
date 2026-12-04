import React from 'react';
import { useNotification } from '../../context/NotificationContext';
import { X, Check, Mail, Bell, ShieldAlert, CreditCard } from 'lucide-react';
import { formatDateTime, formatNotificationBody } from '../../utils/formatters';

export const NotificationDrawer = () => {
  const { isDrawerOpen, toggleDrawer, notifications, lookupMaps, loading, markAsRead } = useNotification();

  if (!isDrawerOpen) return null;

  const getIcon = (templateKey) => {
    switch (templateKey) {
      case 'WELCOME_EMAIL':
        return <Mail className="w-4 h-4 text-emerald-400" />;
      case 'KEY_REVOKED':
        return <ShieldAlert className="w-4 h-4 text-rose-400" />;
      case 'PAYMENT_SUCCESS':
      case 'SUBSCRIPTION_ACTIVATED':
        return <CreditCard className="w-4 h-4 text-indigo-400" />;
      default:
        return <Bell className="w-4 h-4 text-sky-400" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity"
        onClick={toggleDrawer}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-slate-900 border-l border-slate-800 p-6 flex flex-col shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <Bell className="w-5 h-5 text-indigo-400" />
              <h2 className="text-lg font-bold text-white">Notifications</h2>
            </div>
            <button
              onClick={toggleDrawer}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              aria-label="Close notifications"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto py-4 space-y-3">
            {loading ? (
              <div className="flex justify-center py-10">
                <div className="w-8 h-8 border-3 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
              </div>
            ) : notifications.length === 0 ? (
              <div className="text-center py-16 text-slate-500">
                <Bell className="w-10 h-10 mx-auto mb-2 opacity-30" />
                <p className="text-sm">No notifications yet</p>
              </div>
            ) : (
              notifications.map((item) => {
                const bodyText = formatNotificationBody(item, lookupMaps);
                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-xl border transition ${
                      item.isRead
                        ? 'bg-slate-950/60 border-slate-800/70 text-slate-400 opacity-80'
                        : 'bg-slate-800/70 border-indigo-500/40 border-l-4 border-l-indigo-500 text-slate-100 shadow-md'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <div className={`p-1.5 rounded-lg flex-shrink-0 ${item.isRead ? 'bg-slate-900' : 'bg-indigo-500/15'}`}>
                          {getIcon(item.templateKey)}
                        </div>
                        <div className="flex items-center space-x-2 min-w-0">
                          {!item.isRead && (
                            <span className="w-2 h-2 rounded-full bg-indigo-400 flex-shrink-0" />
                          )}
                          <span className={`font-semibold text-sm truncate ${item.isRead ? 'text-slate-300' : 'text-white'}`}>
                            {item.title}
                          </span>
                        </div>
                      </div>

                      {!item.isRead ? (
                        <button
                          onClick={() => markAsRead(item.id)}
                          className="text-xs text-indigo-300 hover:text-white bg-indigo-500/10 hover:bg-indigo-500/20 px-2 py-1 rounded-md flex items-center space-x-1 flex-shrink-0 transition"
                          title="Mark as read"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Mark read</span>
                        </button>
                      ) : (
                        <span className="text-[10px] font-medium text-slate-500 flex-shrink-0">Read</span>
                      )}
                    </div>

                    <p className={`text-xs mt-2.5 leading-relaxed ${item.isRead ? 'text-slate-400' : 'text-slate-200'}`}>
                      {bodyText}
                    </p>

                    <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-800/60 text-[10px] text-slate-500">
                      <span className="uppercase tracking-wider font-medium">{item.channel}</span>
                      <span>{formatDateTime(item.createdAt)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
