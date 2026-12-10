import client from './client';

export const adminApi = {
  getServiceHealth: async (signal) => {
    const response = await client.get('/admin/services/health', { signal });
    return response.data;
  },

  getUsers: async (params = {}) => {
    const response = await client.get('/admin/users', { params });
    return response.data;
  },

  suspendUser: async (id, reason) => {
    const response = await client.put(`/admin/users/${id}/suspend`, { reason });
    return response.data;
  },

  reactivateUser: async (id) => {
    const response = await client.put(`/admin/users/${id}/reactivate`);
    return response.data;
  },
};
