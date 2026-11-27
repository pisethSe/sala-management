import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../redis/redis.service';

// GET /api/health is the public liveness probe Render (and Docker) hit first.
const mockDb = (query = jest.fn().mockResolvedValue({ rows: [{ ok: 1 }] }), ensureTables = jest.fn().mockResolvedValue(undefined)) => ({ pool: { query }, ensureTables });
const mockRedis = (up = true) => ({ ping: jest.fn().mockResolvedValue(up) });

describe('HealthController', () => {
  let controller: HealthController;

  const build = async (db: ReturnType<typeof mockDb>, redis: ReturnType<typeof mockRedis>) => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: DatabaseService, useValue: db },
        { provide: RedisService, useValue: redis },
      ],
    }).compile();
    controller = moduleRef.get(HealthController);
  };

  it('reports everything up', async () => {
    await build(mockDb(), mockRedis(true));
    await expect(controller.health()).resolves.toEqual({ ok: true, redis: 'up', database: 'up' });
  });

  it('reports the database up and redis down when redis is absent (production default)', async () => {
    await build(mockDb(), mockRedis(false));
    await expect(controller.health()).resolves.toEqual({ ok: true, redis: 'down', database: 'up' });
  });

  it('reports ok:false and database:down when the query fails', async () => {
    await build(mockDb(jest.fn().mockRejectedValue(new Error('connection refused'))), mockRedis(true));
    await expect(controller.health()).resolves.toEqual({ ok: false, redis: 'up', database: 'down' });
  });

  it('reports ok:false when the schema migration fails', async () => {
    await build(mockDb(jest.fn(), jest.fn().mockRejectedValue(new Error('migration failed'))), mockRedis(true));
    await expect(controller.health()).resolves.toEqual({ ok: false, redis: 'up', database: 'down' });
  });

  it('reports everything down when redis and the database both fail', async () => {
    await build(mockDb(jest.fn().mockRejectedValue(new Error('down'))), mockRedis(false));
    await expect(controller.health()).resolves.toEqual({ ok: false, redis: 'down', database: 'down' });
  });
});