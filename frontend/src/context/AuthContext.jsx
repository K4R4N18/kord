import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from '../utils/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState(() => localStorage.getItem('kord_theme') || 'dark');

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('kord_theme', theme);
  }, [theme]);

  const refreshMe = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return null;
    }
    try {
      const data = await api.get('/auth/me');
      setUser(data.user);
      if (data.user?.theme) setTheme(data.user.theme);
      return data.user;
    } catch {
      setToken(null);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = useCallback(async (identifier, password) => {
    const data = await api.post('/auth/login', { email: identifier, password });
    setToken(data.token);
    setUser(data.user);
    if (data.user?.theme) setTheme(data.user.theme);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await api.post('/auth/register', payload);
    setToken(data.token);
    setUser(data.user);
    return data;
  }, []);

  const completeProfileSetup = useCallback(async (payload) => {
    const data = await api.post('/auth/setup-profile', payload);
    setUser(data.user);
    return data.user;
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const data = await api.patch('/users/me', payload);
    setUser(data.user);
    if (payload.theme) setTheme(payload.theme);
    return data.user;
  }, []);

  const toggleTheme = useCallback(async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      try {
        await updateProfile({ theme: next });
      } catch {
        // local toggle already applied
      }
    }
  }, [theme, user, updateProfile]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore if token already expired
    }
    setToken(null);
    setUser(null);
  }, []);

  // A stable value keeps consumers from re-rendering on unrelated auth state changes.
  const value = useMemo(
    () => ({
      user,
      loading,
      theme,
      toggleTheme,
      login,
      register,
      completeProfileSetup,
      updateProfile,
      logout,
      refreshMe,
    }),
    [
      user,
      loading,
      theme,
      toggleTheme,
      login,
      register,
      completeProfileSetup,
      updateProfile,
      logout,
      refreshMe,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
