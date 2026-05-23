import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import toast from 'react-hot-toast';

const API_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
});

// Request interceptor: attach JWT token
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor: handle auth errors
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      useAuthStore.getState().logout();
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const authAPI = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  register: (name, email, password) => api.post('/auth/register', { name, email, password }),
  me: () => api.get('/auth/me'),
  updateProfile: (data) => api.patch('/auth/me', data),
};

// ─── Machines ─────────────────────────────────────────────────────────────────
export const machinesAPI = {
  list: () => api.get('/machines'),
  get: (id) => api.get(`/machines/${id}`),
  create: (data) => api.post('/machines', data),
  update: (id, data) => api.patch(`/machines/${id}`, data),
  delete: (id) => api.delete(`/machines/${id}`),
  compare: () => api.get('/metrics/compare'),
};

// ─── Metrics ──────────────────────────────────────────────────────────────────
export const metricsAPI = {
  latest: (machineId) => api.get(`/metrics/latest/${machineId}`),
  history: (machineId, range = '1h', limit = 500) =>
    api.get(`/metrics/history/${machineId}`, { params: { range, limit } }),
  heatmap: (machineId) => api.get(`/metrics/heatmap/${machineId}`),
};

// ─── Predictions ──────────────────────────────────────────────────────────────
export const predictionsAPI = {
  latest: (machineId) => api.get(`/predictions/${machineId}`),
  history: (machineId) => api.get(`/predictions/${machineId}/history`),
};

// ─── Alerts ───────────────────────────────────────────────────────────────────
export const alertsAPI = {
  list: (params) => api.get('/alerts', { params }),
  summary: () => api.get('/alerts/summary'),
  resolve: (id) => api.patch(`/alerts/${id}/resolve`),
  resolveAll: (machineId) => api.patch('/alerts/resolve-all', { machineId }),
};

// ─── Processes ────────────────────────────────────────────────────────────────
export const processesAPI = {
  top: (machineId) => api.get(`/processes/${machineId}/top`),
};

export default api;
