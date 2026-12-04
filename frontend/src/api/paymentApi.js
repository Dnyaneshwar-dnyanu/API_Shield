import client from './client';

export const paymentApi = {
  createOrder: async (data) => {
    const response = await client.post('/payments/create-order', data);
    return response.data;
  },

  verifyPayment: async (data) => {
    const response = await client.post('/payments/verify', data);
    return response.data;
  },

  getHistory: async () => {
    const response = await client.get('/payments/history');
    return response.data;
  },

  getPaymentById: async (id) => {
    const response = await client.get(`/payments/${id}`);
    return response.data;
  },

  getInvoice: async (id) => {
    const response = await client.get(`/payments/${id}/invoice`);
    return response.data;
  },
};
