import { tasksApi } from './tasks.api';

describe('tasksApi', () => {
  it('exposes the CRUD surface', () => {
    expect(typeof tasksApi.getAll).toBe('function');
    expect(typeof tasksApi.getOne).toBe('function');
    expect(typeof tasksApi.create).toBe('function');
    expect(typeof tasksApi.update).toBe('function');
    expect(typeof tasksApi.delete).toBe('function');
  });
});
