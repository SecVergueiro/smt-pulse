import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { ProductionService } from './production.service.js';

// Regra central do apontamento: o lote passa pelas seis etapas na ordem
// SMT → SPI → REFLOW → AOI → ICT → FCT, sem pular nenhuma, e só fecha na última.
// O Prisma é trocado por um banco em memória que responde às mesmas chamadas
// que o serviço faz dentro da transação.

const CODES = ['SMT', 'SPI', 'REFLOW', 'AOI', 'ICT', 'FCT'];

type FakeOptions = {
  completed?: string[];
  batchExists?: boolean;
  stationsFor?: (code: string) => { id: bigint }[];
};

function fakePrisma(options: FakeOptions = {}) {
  const stages = CODES.map((code, index) => ({
    id: BigInt(index + 1),
    code,
    sequenceOrder: index + 1,
    idealCycleTimeSeconds: 1,
    stations: options.stationsFor
      ? options.stationsFor(code)
      : [{ id: BigInt(100 + index) }],
  }));
  const completedIds = (options.completed ?? []).map(
    (code) => stages.find((stage) => stage.code === code)!.id,
  );
  const writes = { stageResults: [] as unknown[], batchStatus: [] as string[] };

  const transaction = {
    batch: {
      findUnique: async () =>
        options.batchExists === false
          ? null
          : {
              id: 1n,
              quantity: 240,
              productionOrderId: 10n,
              startedAt: null,
              productionOrder: { startedAt: null },
              stageResults: completedIds.map((processStageId) => ({
                processStageId,
              })),
            },
      update: async ({ data }: { data: { status: string } }) => {
        writes.batchStatus.push(data.status);
      },
    },
    processStage: { findMany: async () => stages },
    stageResult: {
      count: async () => 0,
      create: async ({ data }: { data: unknown }) => {
        writes.stageResults.push(data);
      },
    },
    machineEvent: { create: async () => undefined },
    productionOrder: {
      update: async () => undefined,
      findUniqueOrThrow: async () => ({
        id: 10n,
        plannedQuantity: 240,
        batches: [{ status: 'COMPLETED', quantity: 240 }],
      }),
    },
  };

  const prisma = {
    $transaction: async (work: (tx: typeof transaction) => Promise<void>) =>
      work(transaction),
  } as unknown as PrismaService;

  return { prisma, writes };
}

function apontamento(stageCode: string) {
  return {
    batchNumber: 'lote-2026-001',
    stageCode,
    status: 'APPROVED' as const,
    processedQuantity: 240,
    rejectedQuantity: 0,
    plannedDurationMinutes: 5.3,
    runDurationMinutes: 4.9,
  };
}

function servico(prisma: PrismaService) {
  const service = new ProductionService(prisma);
  // A leitura final da rastreabilidade não faz parte da regra testada aqui.
  service.getTraceability = async () => ({}) as never;
  return service;
}

describe('ProductionService: ordem das etapas', () => {
  it('aceita a primeira etapa (SMT) num lote novo', async () => {
    const { prisma, writes } = fakePrisma();
    await servico(prisma).recordStageResult(apontamento('SMT'));
    expect(writes.stageResults).toHaveLength(1);
    expect(writes.batchStatus).toEqual(['IN_PROGRESS']);
  });

  it('recusa pular etapa e diz qual é a próxima', async () => {
    const { prisma, writes } = fakePrisma({ completed: ['SMT'] });
    await expect(
      servico(prisma).recordStageResult(apontamento('REFLOW')),
    ).rejects.toThrow(new BadRequestException('A próxima etapa do lote é SPI'));
    expect(writes.stageResults).toHaveLength(0);
  });

  it('recusa repetir uma etapa já concluída', async () => {
    const { prisma } = fakePrisma({ completed: ['SMT', 'SPI'] });
    await expect(
      servico(prisma).recordStageResult(apontamento('SPI')),
    ).rejects.toThrow(
      new BadRequestException('A próxima etapa do lote é REFLOW'),
    );
  });

  it('fecha o lote só na última etapa (FCT)', async () => {
    const { prisma, writes } = fakePrisma({
      completed: ['SMT', 'SPI', 'REFLOW', 'AOI', 'ICT'],
    });
    await servico(prisma).recordStageResult(apontamento('FCT'));
    expect(writes.batchStatus).toEqual(['COMPLETED']);
  });

  it('recusa apontar num lote que já concluiu as seis etapas', async () => {
    const { prisma } = fakePrisma({ completed: CODES });
    await expect(
      servico(prisma).recordStageResult(apontamento('FCT')),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('recusa a etapa quando não há estação ativa para ela', async () => {
    const { prisma } = fakePrisma({
      completed: ['SMT'],
      stationsFor: (code) => (code === 'SPI' ? [] : [{ id: 1n }]),
    });
    await expect(
      servico(prisma).recordStageResult(apontamento('SPI')),
    ).rejects.toThrow(
      new ConflictException('Nenhuma estação ativa configurada para SPI'),
    );
  });

  it('responde 404 para lote inexistente', async () => {
    const { prisma } = fakePrisma({ batchExists: false });
    await expect(
      servico(prisma).recordStageResult(apontamento('SMT')),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
