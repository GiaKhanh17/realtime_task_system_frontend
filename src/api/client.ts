import axios from 'axios';
import { getTokens, setTokens, clearTokens } from '../utils/tokenManager';

// Dùng /api để đi qua Vite proxy → backend 127.0.0.1:3001
const HTTP_BASE_URL =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_BACKEND_HTTP_URL) ||
  '/api';

const api = axios.create({
  baseURL: HTTP_BASE_URL,
  withCredentials: true
});

// Backend wrap response: { success, data, timestamp } → unwrap thành data
api.interceptors.response.use(
  (res) => {
    if (res.data && typeof res.data === 'object' && 'data' in res.data && res.data.success === true) {
      res.data = res.data.data;
    }
    return res;
  },
  (err) => Promise.reject(err)
);

api.interceptors.request.use((config) => {
  const url = (config.url || '').toString();
  if (url.includes('/auth/refresh')) {
    return config;
  }
  const tokens = getTokens();
  if (tokens?.accessToken) {
    config.headers.set('Authorization', `Bearer ${tokens.accessToken}`);
  }
  return config;
});

let isRefreshing = false;
let refreshQueue: Array<() => void> = [];

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      const url = originalRequest?.url || '';
      if (url.includes('/auth/login') || url.includes('/auth/register')) {
        return Promise.reject(error);
      }
      const tokens = getTokens();
      if (!tokens?.refreshToken) {
        clearTokens();
        window.dispatchEvent(new CustomEvent('auth:logged-out'));
        return Promise.reject(error);
      }

      if (isRefreshing) {
        await new Promise<void>((resolve) => {
          refreshQueue.push(resolve);
        });
        return api(originalRequest);
      }

      isRefreshing = true;
      originalRequest._retry = true;

      try {
        const res = await api.post('/auth/refresh', { refreshToken: tokens.refreshToken });
        const { accessToken, refreshToken } = res.data;
        setTokens({ accessToken, refreshToken });
        window.dispatchEvent(
          new CustomEvent('auth:tokens-updated', {
            detail: { accessToken, refreshToken }
          })
        );
        refreshQueue.forEach((fn) => fn());
        refreshQueue = [];
        return api(originalRequest);
      } catch (refreshError) {
        clearTokens();
        window.dispatchEvent(new CustomEvent('auth:logged-out'));
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default api;

