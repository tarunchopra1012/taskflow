import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';

// Singleton Axios instance used by all React data-access functions
const httpClient: AxiosInstance = axios.create({
  baseURL: process.env['NX_PUBLIC_API_URL'] || '',
  headers: { 'Content-Type': 'application/json' },
  timeout: 30_000,
});

// Request interceptor — attach JWT from localStorage on every request
httpClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem('access_token');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor — on 401, clear token and redirect to login
httpClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('access_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  },
);

export { httpClient };
