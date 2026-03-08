import api from './client';
import { Tokens } from '../utils/tokenManager';

export type User = {
  id: string;
  email: string;
};

export type AuthResponse = {
  user: User;
  accessToken: string;
  refreshToken: string;
};

export async function login(payload: { email: string; password: string }): Promise<AuthResponse> {
  const res = await api.post<AuthResponse>('/auth/login', payload);
  return res.data;
}

export async function register(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await api.post<AuthResponse>('/auth/register', payload);
  return res.data;
}

export async function refreshTokens(): Promise<Tokens> {
  const res = await api.post<{ accessToken: string; refreshToken: string }>('/auth/refresh');
  return res.data;
}

export async function getCurrentUser(): Promise<User> {
  const res = await api.get<User>('/users/me');
  return res.data;
}

