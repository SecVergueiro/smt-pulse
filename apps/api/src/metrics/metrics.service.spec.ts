import { PrismaService } from '../database/prisma.service.js';
import { ProcessStageCode } from '../production/domain/manufacturing.models.js';
import { MetricsService } from './metrics.service.js';

describe('MetricsService', () => {
  let service: MetricsService;

  beforeEach(() => {
    service = new MetricsService({} as PrismaService);
  });

  it('calculates OEE as availability × performance × quality', () => {
    const factors = service.calculateOee({
      stationCode: 'TEST-01',
      stageCode: ProcessStageCode.ICT,
      plannedMinutes: 100,
      runMinutes: 80,
      idealCycleTimeSeconds: 1,
      totalBoards: 4_320,
      goodBoards: 4_104,
    });

    expect(factors.availability).toBe(0.8);
    expect(factors.performance).toBe(0.9);
    expect(factors.quality).toBe(0.95);
    expect(factors.oee).toBe(0.684);
  });

  it('returns zeroes when the station has no production', () => {
    const factors = service.calculateOee({
      stationCode: 'TEST-01',
      stageCode: ProcessStageCode.SPI,
      plannedMinutes: 0,
      runMinutes: 0,
      idealCycleTimeSeconds: 2,
      totalBoards: 0,
      goodBoards: 0,
    });

    expect(factors).toEqual({
      availability: 0,
      performance: 0,
      quality: 0,
      oee: 0,
    });
  });
});
