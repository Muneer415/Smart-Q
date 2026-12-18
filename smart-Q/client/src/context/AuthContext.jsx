import { createContext, useState, useEffect, useContext } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

const requestErrorMessage = (error, fallback) => {
  if (error.response) return error.response.data?.message || fallback;
  if (error.request) {
    return 'Cannot connect to the SmartQ API. Start MongoDB and run npm run dev in the server folder.';
  }
  return fallback;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkUserLoggedIn = async () => {
      const storedToken = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');

      if (storedToken && storedUser) {
        try {
          // Verify token against back-end to ensure it is still valid
          const response = await api.get('/auth/me');
          setUser(response.data.data);
          localStorage.setItem('user', JSON.stringify(response.data.data));
        } catch (error) {
          console.error('Session expired or token invalid', error);
          logout();
        }
      }
      setLoading(false);
    };

    checkUserLoggedIn();
  }, []);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const response = await api.post('/auth/login', { email, password });
      const { token, ...userData } = response.data.data;
      
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(userData));
      setUser(userData);
      
      return { success: true, user: userData };
    } catch (error) {
      return {
        success: false,
        message: requestErrorMessage(error, 'Login failed')
      };
    } finally {
      setLoading(false);
    }
  };

  const register = async (name, email, password, phone = '', role = 'customer', registrationToken = '') => {
    setLoading(true);
    try {
      const response = await api.post('/auth/register', { name, email, password, phone, role, ...(registrationToken ? { registrationToken } : {}) });
      const { token, ...userData } = response.data.data;
      
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(userData));
      setUser(userData);
      
      return { success: true, user: userData };
    } catch (error) {
      return {
        success: false,
        message: requestErrorMessage(error, 'Registration failed')
      };
    } finally {
      setLoading(false);
    }
  };

  const requestOtp = async (payload) => {
    try {
      const response = await api.post('/auth/otp/request', payload);
      return { success: true, ...response.data };
    } catch (error) {
      return { success: false, message: requestErrorMessage(error, 'Unable to send a verification code') };
    }
  };

  const verifyOtp = async (payload) => {
    setLoading(true);
    try {
      const response = await api.post('/auth/otp/verify', payload);
      if (payload.purpose !== 'register') {
        const { token, ...userData } = response.data.data;
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(userData));
        setUser(userData);
      }
      return { success: true, ...response.data };
    } catch (error) {
      return { success: false, message: requestErrorMessage(error, 'Verification failed') };
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  const refreshUser = async () => {
    const response = await api.get('/auth/me');
    const userData = response.data.data;
    setUser(userData);
    localStorage.setItem('user', JSON.stringify(userData));
    return userData;
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, requestOtp, verifyOtp, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
