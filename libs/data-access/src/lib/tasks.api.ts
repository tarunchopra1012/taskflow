import { Task, TasksApi } from '@taskflow/types';
import { httpClient } from './http.client';

export const tasksApi = {
  getAll: () => httpClient.get<Task[]>(TasksApi.GetAll).then((res) => res.data),

  getOne: (id: string) => httpClient.get<Task>(`${TasksApi.GetOne}${id}`).then((res) => res.data),

  create: (payload: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>) =>
    httpClient.post<Task>(TasksApi.Create, payload).then((res) => res.data),

  update: (id: string, payload: Partial<Task>) =>
    httpClient.put<Task>(`${TasksApi.Update}${id}`, payload).then((res) => res.data),

  delete: (id: string) => httpClient.delete(`${TasksApi.Delete}${id}`).then((res) => res.data),
};
