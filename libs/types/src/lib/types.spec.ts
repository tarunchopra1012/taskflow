import { TaskStatus, UserRole, TasksApi } from '../index';

describe('shared types', () => {
  it('exposes stable TaskStatus enum values', () => {
    expect(TaskStatus.InProgress).toBe('in_progress');
  });

  it('exposes stable UserRole enum values', () => {
    expect(UserRole.Admin).toBe('admin');
  });

  it('defines task API endpoint paths', () => {
    expect(TasksApi.GetAll).toBe('/api/tasks/tasks');
  });
});
