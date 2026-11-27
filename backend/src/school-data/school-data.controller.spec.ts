import { Test } from '@nestjs/testing';
import { SchoolDataController } from './school-data.controller';
import { SchoolDataService } from './school-data.service';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../redis/redis.service';

// The HTTP layer for the single school document stored at /api/data.
const document = { settings: { schoolName: 'Sala Secondary School' }, classes: [{ id: 'c1', name: 'Grade 12' }], fees: [] };

const mockDb = () => ({ loadData: jest.fn().mockResolvedValue(document), saveData: jest.fn().mockResolvedValue(undefined), importStudents: jest.fn().mockResolvedValue(undefined), pool: { query: jest.fn() } });
const mockRedis = () => ({ get: jest.fn().mockResolvedValue(null), set: jest.fn(), del: jest.fn(), ping: jest.fn().mockResolvedValue(false) });

describe('SchoolDataController', () => {
  let controller: SchoolDataController;
  let service: SchoolDataService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SchoolDataController],
      providers: [
        SchoolDataService,
        { provide: DatabaseService, useFactory: mockDb },
        { provide: RedisService, useFactory: mockRedis },
      ],
    }).compile();
    controller = moduleRef.get(SchoolDataController);
    service = moduleRef.get(SchoolDataService);
  });

  describe('GET /api/data', () => {
    it('returns the document inside a data key', async () => {
      await expect(controller.get()).resolves.toEqual({ data: document });
    });

    it('returns data: null when nothing is stored yet', async () => {
      jest.spyOn(service, 'load').mockResolvedValueOnce(null);
      await expect(controller.get()).resolves.toEqual({ data: null });
    });
  });

  describe('PUT /api/data', () => {
    it('saves the document and reports ok', async () => {
      await expect(controller.put(document)).resolves.toEqual({ ok: true });
    });

    it('rejects a payload with no settings object', async () => {
      await expect(controller.put({ classes: [] })).rejects.toThrow('Invalid data');
    });

    it('rejects a payload that is not an object', async () => {
      await expect(controller.put(null as never)).rejects.toThrow('Invalid data');
      await expect(controller.put('nope' as never)).rejects.toThrow('Invalid data');
    });

    it('imports students when the payload still carries a students array', async () => {
      const db = mockDb();
      const moduleRef = await Test.createTestingModule({
        controllers: [SchoolDataController],
        providers: [
          SchoolDataService,
          { provide: DatabaseService, useValue: db },
          { provide: RedisService, useValue: mockRedis() },
        ],
      }).compile();
      controller = moduleRef.get(SchoolDataController);
      await expect(controller.put({ settings: {}, students: [{ name: 'Imported' }] })).resolves.toEqual({ ok: true });
      expect(db.importStudents).toHaveBeenCalledWith([{ name: 'Imported' }]);
    });
  });
});