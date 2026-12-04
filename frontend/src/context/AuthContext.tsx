import React, { createContext, useContext, useState, useEffect } from 'react';
import api, { setAccessToken } from '../lib/axios';

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: 'USER' | 'ADMIN';
  avatar?: string;
  createdAt: string;
  updatedAt: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function extractAuthErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'string' && error.trim()) {
    return error;
  }

  const errObj = error as any;
  const data = errObj?.response?.data;

  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    const fieldMessages = data.errors
      .map((item: any) => item?.message)
      .filter((msg: unknown) => typeof msg === 'string' && msg.trim().length > 0);
    if (fieldMessages.length > 0) {
      return fieldMessages.join('. ');
    }
  }

  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message;
  }

  if (!errObj?.response) {
    return 'Unable to reach the authentication server. Please verify your network connection and backend service status.';
  }

  if (typeof errObj?.message === 'string' && errObj.message.trim()) {
    return errObj.message;
  }

  return fallback;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Silent authentication check on startup
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        const refreshResponse = await api.post('/auth/refresh');
        const { accessToken } = refreshResponse.data;
        setAccessToken(accessToken);

        const meResponse = await api.get('/auth/me');
        setUser(meResponse.data.user);
      } catch {
        setAccessToken(null);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const login = async (email: string, password: string, rememberMe: boolean) => {
    try {
      const response = await api.post('/auth/login', {
        email: email.trim().toLowerCase(),
        password,
        rememberMe
      });
      const { accessToken, user: userData } = response.data;
      setAccessToken(accessToken);
      setUser(userData);
    } catch (error: unknown) {
      setAccessToken(null);
      setUser(null);
      throw extractAuthErrorMessage(error, 'Login failed. Please check your credentials.');
    }
  };

  const register = async (fullName: string, email: string, password: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedName = fullName.trim();

    try {
      await api.post('/auth/register', {
        fullName: trimmedName,
        email: normalizedEmail,
        password
      });
    } catch (error: unknown) {
      setAccessToken(null);
      setUser(null);
      throw extractAuthErrorMessage(error, 'Registration failed. Please verify your details and try again.');
    }

    // Automatically log in after successful registration
    await login(normalizedEmail, password, false);
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      console.error('Logout error on backend:', error);
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
