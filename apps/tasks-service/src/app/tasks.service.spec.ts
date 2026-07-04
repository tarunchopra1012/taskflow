import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { TasksService } from './tasks.service';
import { TaskEntity } from './entities/task.entity';

const mockTaskRepository = {
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  remove: jest.fn(),
};

describe('TasksService', () => {
  let service: TasksService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        { provide: getRepositoryToken(TaskEntity), useValue: mockTaskRepository },
      ],
    }).compile();

    service = module.get<TasksService>(TasksService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('findOne', () => {
    it('throws NotFoundException when the task does not exist', async () => {
      mockTaskRepository.findOne.mockResolvedValue(null);
      await expect(service.findOne('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('persists a new task', async () => {
      const dto = { title: 'Ship it' };
      const entity = { id: 'uuid-1', ...dto };
      mockTaskRepository.create.mockReturnValue(entity);
      mockTaskRepository.save.mockResolvedValue(entity);

      const result = await service.create(dto);

      expect(mockTaskRepository.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual(entity);
    });
  });
});
