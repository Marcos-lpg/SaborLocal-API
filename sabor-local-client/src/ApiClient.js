
import axios from 'axios';

const resolverBaseUrl = () => {
  const envUrl = import.meta?.env?.VITE_API_URL;
  if (envUrl && String(envUrl).trim()) {
    return String(envUrl).trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:5037/api';
    }
  }
  
  return 'https://saborlocal-api-1se5.onrender.com/api';
};

// Configuración base de Axios
const api = axios.create({
  baseURL: resolverBaseUrl(),
  timeout: 4000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export default api;




