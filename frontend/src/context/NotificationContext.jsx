import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { notificationApi } from '../api/notificationApi';
import { catalogApi } from '../api/catalogApi';

const NotificationContext = createContext(null);

export const NotificationProvider = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [lookupMaps, setLookupMaps] = useState({ apisById: {}, plansById: {} });
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const fetchUnreadCount = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const data = await notificationApi.getUnreadCount();
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Ignore background error
    }
  }, [isAuthenticated]);

  const fetchLookupMetadata = useCallback(async () => {
    try {
      const catalog = await catalogApi.listCatalog({ page: 0, size: 50 });
      const apis = catalog?.content || [];
      const apisById = {};
      apis.forEach((a) => {
        apisById[a.id] = a;
      });
      setLookupMaps((prev) => ({ ...prev, apisById }));
    } catch {
      // Ignore optional lookup errors
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [notifRes] = await Promise.all([
        notificationApi.getMyNotifications({ page: 0, size: 20 }),
        fetchLookupMetadata(),
      ]);
      const items = notifRes.content || [];
      setNotifications(items);
      fetchUnreadCount();
    } catch {
      // Ignore error
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, fetchLookupMetadata, fetchUnreadCount]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchUnreadCount();
      const interval = setInterval(fetchUnreadCount, 30000);
      return () => clearInterval(interval);
    } else {
      setUnreadCount(0);
      setNotifications([]);
    }
  }, [isAuthenticated, fetchUnreadCount]);

  const toggleDrawer = () => {
    if (!isDrawerOpen) {
      fetchNotifications();
    }
    setIsDrawerOpen((prev) => !prev);
  };

  const markAsRead = async (id) => {
    const target = notifications.find((n) => n.id === id);
    if (!target || target.isRead) return;

    // Optimistic immediate UI update
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await notificationApi.markAsRead(id);
      fetchUnreadCount();
    } catch {
      // Revert if API fails
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: false } : n))
      );
      fetchUnreadCount();
    }
  };

  return (
    <NotificationContext.Provider
      value={{
        unreadCount,
        notifications,
        lookupMaps,
        isDrawerOpen,
        loading,
        toggleDrawer,
        markAsRead,
        refresh: fetchNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotification must be used within a NotificationProvider');
  }
  return context;
};
