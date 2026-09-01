import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { ProductionService } from './production.service.js';

describe('ProductionService', () => {
  let service: ProductionService;

  beforeEach(() => {
    service = new ProductionService({} as PrismaService);
  });

  it('rejects an OP whose single batch differs from the planned quantity', async () => {
    await expect(
      service.createProductionOrder({
        orderNumber: 'OP-100',
        productCode: 'PCB-01',
        productName: 'Placa de controle',
        plannedQuantity: 100,
        batchNumber: 'LOTE-100',
        batchQuantity: 80,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a run duration greater than the planned window', async () => {
    await expect(
      service.recordStageResult({
        batchNumber: 'LOTE-100',
        stageCode: 'SMT',
        status: 'APPROVED',
        processedQuantity: 100,
        rejectedQuantity: 0,
        plannedDurationMinutes: 30,
        runDurationMinutes: 31,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an approved result containing rejected boards', async () => {
    await expect(
      service.recordStageResult({
        batchNumber: 'LOTE-100',
        stageCode: 'AOI',
        status: 'APPROVED',
        processedQuantity: 100,
        rejectedQuantity: 2,
        plannedDurationMinutes: 30,
        runDurationMinutes: 28,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
