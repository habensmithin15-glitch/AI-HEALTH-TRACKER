import axios from 'axios';

const api = axios.create({
  // VITE_API_URL can override the backend URL (e.g. http://localhost:5000/api for local dev).
  baseURL: import.meta.env.VITE_API_URL || 'https://ai-health-tracker-zpkx.onrender.com/api',
  headers: {
    'Content-Type': 'application/json',
  },
  // The Render backend can take ~50s to wake from sleep; don't hang forever.
  timeout: 70000,
});

// Intercept requests to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Turns any request error into a message that can be shown to the user.
export const getErrorMessage = (err, fallback = 'Something went wrong. Please try again.') => {
  if (err?.response) {
    const data = err.response.data;
    if (data && typeof data === 'object' && (data.msg || data.error)) return data.msg || data.error;
    if (err.response.status >= 500) return 'The server ran into a problem. Please try again in a moment.';
    return fallback;
  }
  if (err?.code === 'ECONNABORTED') {
    return 'The server is taking too long to respond (it may be waking up). Please try again.';
  }
  if (err?.request) {
    return 'Cannot reach the server. Check your connection and try again.';
  }
  return fallback;
};

export default api;
