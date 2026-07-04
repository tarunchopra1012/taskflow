import { User } from './user.types';

// Payload encoded inside the JWT access token
export interface JwtPayload {
  sub: string; // user id
  email: string;
  role: string;
}

// Shape returned by the auth-service on successful login/register
export interface AuthTokens {
  access_token: string;
  refresh_token?: string;
}

export interface AuthResponse extends AuthTokens {
  user: Pick<User, 'id' | 'email' | 'firstName' | 'lastName' | 'role'>;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}
