import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { StudentsController } from './students.controller';
import { StudentsService } from './students.service';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../redis/redis.service';
import { ValidationException } from '../common/api-exceptions.filter';

// The HTTP layer: every route under /api/students, its status codes and payloads.
const student = { id: 'sabc1234', code: 'STU-005', name: 'Test Student', gender: 'Female', dob: null, classId: null, status: 'Active', guardian: 'G', phone: 'P', address: '' };

const mockDb = () => ({ pool: { query: jest.fn().mockResolvedValue({ rows: [] }), connect: jest.fn() }, loadData: jest.fn() });
const mockRedis = () => ({ get: jest.fn().mockResolvedValue(null), set: jest.fn(), del: jest.fn(), ping: jest.fn().mockResolvedValue(true) });

describe('StudentsController', () => {
  let controller: StudentsController;
  let service: { listStudents: jest.Mock; createStudent: jest.Mock; getStudent: jest.Mock; updateStudent: jest.Mock; deleteStudent: jest.Mock; deleteAllStudents: jest.Mock };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [StudentsController],
      providers: [
        StudentsService,
        { provide: DatabaseService, useFactory: mockDb },
        { provide: RedisService, useFactory: mockRedis },
      ],
    }).compile();
    controller = moduleRef.get(StudentsController);
    service = moduleRef.get(StudentsService);
    jest.spyOn(service, 'listStudents').mockResolvedValue([student] as never);
    jest.spyOn(service, 'createStudent').mockResolvedValue(student as never);
    jest.spyOn(service, 'getStudent').mockResolvedValue(student as never);
    jest.spyOn(service, 'updateStudent').mockResolvedValue(student as never);
    jest.spyOn(service, 'deleteStudent').mockResolvedValue(true);
    jest.spyOn(service, 'deleteAllStudents').mockResolvedValue(undefined);
  });

  describe('GET /api/students', () => {
    it('wraps the list in a students key', async () => {
      await expect(controller.list()).resolves.toEqual({ students: [student] });
    });
  });

  describe('POST /api/students', () => {
    it('creates a student and returns it in a student key', async () => {
      await expect(controller.create({ name: 'New', guardian: 'G', phone: 'P' }))
        .resolves.toEqual({ student });
      expect(service.createStudent).toHaveBeenCalledWith({ name: 'New', guardian: 'G', phone: 'P' });
    });

    it('propagates validation errors as 400', async () => {
      service.createStudent.mockRejectedValueOnce(new ValidationException('Full name is required'));
      await expect(controller.create({ name: '' })).rejects.toThrow('Full name is required');
    });
  });

  describe('GET /api/students/:id', () => {
    it('returns the student', async () => {
      await expect(controller.get('sabc1234')).resolves.toEqual({ student });
      expect(service.getStudent).toHaveBeenCalledWith('sabc1234');
    });

    it('throws NotFoundException when the student is missing', async () => {
      service.getStudent.mockResolvedValueOnce(null as never);
      await expect(controller.get('nope')).rejects.toThrow(NotFoundException);
    });
  });

  describe('PUT /api/students/:id', () => {
    it('updates and returns the student', async () => {
      await expect(controller.update('sabc1234', { name: 'Renamed' }))
        .resolves.toEqual({ student });
      expect(service.updateStudent).toHaveBeenCalledWith('sabc1234', { name: 'Renamed' });
    });

    it('throws NotFoundException when the student is missing', async () => {
      service.updateStudent.mockResolvedValueOnce(null as never);
      await expect(controller.update('nope', { name: 'x' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('DELETE /api/students/:id', () => {
    it('reports ok when a row was removed', async () => {
      await expect(controller.remove('sabc1234')).resolves.toEqual({ ok: true });
      expect(service.deleteStudent).toHaveBeenCalledWith('sabc1234');
    });

    it('throws NotFoundException when nothing was removed', async () => {
      service.deleteStudent.mockResolvedValueOnce(false);
      await expect(controller.remove('nope')).rejects.toThrow(NotFoundException);
    });
  });

  describe('DELETE /api/students (clear all)', () => {
    it('deletes every student and reports ok', async () => {
      await expect(controller.removeAll()).resolves.toEqual({ ok: true });
      expect(service.deleteAllStudents).toHaveBeenCalled();
    });
  });
});