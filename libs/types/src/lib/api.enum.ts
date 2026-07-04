// All API endpoint paths — single source of truth
// Used by the React SPA for axios calls.
// Several members intentionally share a base path (differentiated by HTTP verb
// and an appended :id), so the duplicate-value lint rule is disabled here.
/* eslint-disable @typescript-eslint/no-duplicate-enum-values */
export enum AuthApi {
  Login = '/api/auth/login',
  Register = '/api/auth/register',
  Refresh = '/api/auth/refresh',
  Logout = '/api/auth/logout',
}

export enum TasksApi {
  GetAll = '/api/tasks/tasks',
  GetOne = '/api/tasks/tasks/', // append :id
  Create = '/api/tasks/tasks',
  Update = '/api/tasks/tasks/', // append :id
  Delete = '/api/tasks/tasks/', // append :id
}

export enum UsersApi {
  GetAll = '/api/users/users',
  GetOne = '/api/users/users/',
  GetMe = '/api/users/users/me',
  Update = '/api/users/users/',
}
