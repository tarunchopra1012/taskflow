import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { UserEntity } from './entities/user.entity';

// Why mock the repository? Unit tests should test the service logic in isolation.
// If we used a real DB, this becomes an integration test and requires DB setup in CI.
const mockUserRepository = {
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
};

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(UserEntity), useValue: mockUserRepository },
        {
          provide: JwtService,
          useValue: { sign: jest.fn().mockReturnValue('mock-jwt-token') },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    module.get<Repository<UserEntity>>(getRepositoryToken(UserEntity));
  });

  afterEach(() => jest.clearAllMocks());

  describe('login', () => {
    it('should throw UnauthorizedException for invalid credentials', async () => {
      mockUserRepository.findOne.mockResolvedValue(null);

      await expect(service.login({ email: 'test@test.com', password: 'wrong' })).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should return tokens on valid credentials', async () => {
      const hashedPassword = await bcrypt.hash('Password123!', 12);
      mockUserRepository.findOne.mockResolvedValue({
        id: 'uuid-1',
        email: 'test@test.com',
        password: hashedPassword,
        firstName: 'Ada',
        lastName: 'Lovelace',
        role: 'member',
      });

      const result = await service.login({
        email: 'test@test.com',
        password: 'Password123!',
      });

      expect(result).toHaveProperty('access_token', 'mock-jwt-token');
      expect(result.user.email).toBe('test@test.com');
    });
  });
});
