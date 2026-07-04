import { User, UsersApi } from '@taskflow/types';
import { httpClient } from './http.client';

export const usersApi = {
  getAll: () => httpClient.get<User[]>(UsersApi.GetAll).then((res) => res.data),

  getMe: () => httpClient.get<User>(UsersApi.GetMe).then((res) => res.data),

  getOne: (id: string) => httpClient.get<User>(`${UsersApi.GetOne}${id}`).then((res) => res.data),

  update: (id: string, payload: Partial<User>) =>
    httpClient.put<User>(`${UsersApi.Update}${id}`, payload).then((res) => res.data),
};
