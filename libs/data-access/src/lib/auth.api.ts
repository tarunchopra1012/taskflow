import { AuthApi, AuthResponse, LoginRequest, RegisterRequest } from '@taskflow/types';
import { httpClient } from './http.client';

export const authApi = {
  login: (payload: LoginRequest) =>
    httpClient.post<AuthResponse>(AuthApi.Login, payload).then((res) => res.data),

  register: (payload: RegisterRequest) =>
    httpClient.post<AuthResponse>(AuthApi.Register, payload).then((res) => res.data),

  logout: () => httpClient.post(AuthApi.Logout).then((res) => res.data),
};
