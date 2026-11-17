import React, { createContext, useState, useEffect } from 'react';
import api from '../services/api';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkLoggedIn = async () => {
      const token = localStorage.getItem('token');
      if (token) {
        try {
          const res = await api.get('/auth/profile');
          setUser(res.data);
        } catch (err) {
          console.error(err);
          // Only discard the token when the server rejects it. A network error or a
          // slow cold start should not log the user out.
          if (err.response?.status === 401) {
            localStorage.removeItem('token');
          }
        }
      }
      setLoading(false);
    };

    checkLoggedIn();
  }, []);

  const loadProfileWithToken = async (token) => {
    if (!token) throw new Error('No token returned by server');
    localStorage.setItem('token', token);
    try {
      const profileRes = await api.get('/auth/profile');
      setUser(profileRes.data);
    } catch (err) {
      localStorage.removeItem('token');
      throw err;
    }
  };

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email: email.trim(), password });
    await loadProfileWithToken(res.data?.token);
  };

  const register = async (userData) => {
    const res = await api.post('/auth/register', { ...userData, email: userData.email.trim() });
    await loadProfileWithToken(res.data?.token);
  };

  const updateProfile = async (profileData) => {
    const res = await api.put('/auth/profile', profileData);
    setUser(res.data);
  };

  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, updateProfile, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
