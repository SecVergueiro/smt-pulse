import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import {
  MachineState,
  ProductionStatus,
  TestStatus,
} from '../generated/prisma/client.js';
import { CreateProductionOrderDto } from './dto/create-production-order.dto.js';
import { RecordStageResultDto } from './dto/record-stage-result.dto.js';

@Injectable()
export class ProductionService {
  constructor(private readonly prisma: PrismaService) {}

  async listStages() {
    const stages = await this.prisma.processStage.findMany({
      orderBy: { sequenceOrder: 'asc' },
      include: {
        stations: {
          where: { active: true },
          orderBy: { id: 'asc' },
        },
      },
    });

    return stages.map((stage) => ({
      id: stage.id,
      code: stage.code,
      name: stage.name,
      shortName: stage.shortName,
      sequence: stage.sequenceOrder,
      qualityGate: stage.qualityGate,
      idealCycleTimeSeconds: Number(stage.idealCycleTimeSeconds),
      stations: stage.stations.map((station) => ({
        id: station.id.toString(),
        stationCode: station.stationCode,
        name: station.name,
        equipmentType: station.equipmentType,
      })),
    }));
  }

  async getOperationalContext() {
    const [stages, orders] = await Promise.all([
      this.prisma.processStage.findMany({
        orderBy: { sequenceOrder: 'asc' },
      }),
      this.prisma.productionOrder.findMany({
        where: { status: { not: ProductionStatus.CANCELLED } },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          batches: {
            orderBy: { createdAt: 'asc' },
            include: {
              stageResults: {
                select: { processStageId: true },
              },
            },
          },
        },
      }),
    ]);

    const batches = orders.flatMap((order) =>
      order.batches.map((batch) => {
        const completedStageIds = new Set(
          batch.stageResults.map((result) => result.processStageId),
        );
        const nextStage = stages.find(
          (stage) => !completedStageIds.has(stage.id),
        );
        return {
          id: batch.id.toString(),
          batchNumber: batch.batchNumber,
          quantity: batch.quantity,
          status: batch.status,
          orderNumber: order.orderNumber,
          productCode: order.productCode,
          completedStages: completedStageIds.size,
          totalStages: stages.length,
          nextStage: nextStage
            ? {
                code: nextStage.code,
                name: nextStage.name,
                sequence: nextStage.sequenceOrder,
              }
            : null,
        };
      }),
    );

    return {
      stages: stages.map((stage) => ({
        code: stage.code,
        name: stage.name,
        sequence: stage.sequenceOrder,
      })),
      orders: orders.map((order) => ({
        id: order.id.toString(),
        orderNumber: order.orderNumber,
        productCode: order.productCode,
        productName: order.productName,
        plannedQuantity: order.plannedQuantity,
        status: order.status,
        batchCount: order.batches.length,
      })),
      batches,
    };
  }

  async createProductionOrder(dto: CreateProductionOrderDto) {
    if (dto.batchQuantity !== dto.plannedQuantity) {
      throw new BadRequestException(
        'Neste MVP, cada OP usa um único lote com a mesma quantidade planejada',
      );
    }

    try {
      const order = await this.prisma.productionOrder.create({
        data: {
          orderNumber: dto.orderNumber.trim().toUpperCase(),
          productCode: dto.productCode.trim().toUpperCase(),
          productName: dto.productName.trim(),
          plannedQuantity: dto.plannedQuantity,
          plannedStartAt: dto.plannedStartAt
            ? new Date(dto.plannedStartAt)
            : null,
          batches: {
            create: {
              batchNumber: dto.batchNumber.trim().toUpperCase(),
              quantity: dto.batchQuantity,
            },
          },
        },
        include: { batches: true },
      });

      return {
        id: order.id.toString(),
        orderNumber: order.orderNumber,
        productCode: order.productCode,
        productName: order.productName,
        plannedQuantity: order.plannedQuantity,
        status: order.status,
        batch: {
          id: order.batches[0].id.toString(),
          batchNumber: order.batches[0].batchNumber,
          quantity: order.batches[0].quantity,
          status: order.batches[0].status,
        },
      };
    } catch (error: unknown) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('Número de OP ou lote já cadastrado');
      }
      throw error;
    }
  }

  async recordStageResult(dto: RecordStageResultDto) {
    if (dto.runDurationMinutes > dto.plannedDurationMinutes) {
      throw new BadRequestException(
        'O tempo rodando não pode superar o tempo planejado',
      );
    }
    if (dto.rejectedQuantity > dto.processedQuantity) {
      throw new BadRequestException(
        'A quantidade rejeitada não pode superar a processada',
      );
    }
    if (dto.status === 'APPROVED' && dto.rejectedQuantity > 0) {
      throw new BadRequestException(
        'Um resultado aprovado não pode possuir unidades rejeitadas',
      );
    }
    if (dto.status === 'REJECTED' && dto.rejectedQuantity === 0) {
      throw new BadRequestException(
        'Informe ao menos uma unidade rejeitada para um resultado reprovado',
      );
    }

    const normalizedBatch = dto.batchNumber.trim().toUpperCase();
    const normalizedStage = dto.stageCode.trim().toUpperCase();

    await this.prisma.$transaction(async (transaction) => {
      const [batch, stages] = await Promise.all([
        transaction.batch.findUnique({
          where: { batchNumber: normalizedBatch },
          include: {
            productionOrder: {
              select: { startedAt: true },
            },
            stageResults: {
              select: { processStageId: true },
            },
          },
        }),
        transaction.processStage.findMany({
          orderBy: { sequenceOrder: 'asc' },
          include: {
            stations: {
              where: { active: true },
              orderBy: { id: 'asc' },
              take: 1,
            },
          },
        }),
      ]);

      if (!batch) {
        throw new NotFoundException(`Lote ${normalizedBatch} não encontrado`);
      }
      if (dto.processedQuantity > batch.quantity) {
        throw new BadRequestException(
          'A quantidade processada não pode superar o tamanho do lote',
        );
      }

      const completedStageIds = new Set(
        batch.stageResults.map((result) => result.processStageId),
      );
      const expectedStage = stages.find(
        (stage) => !completedStageIds.has(stage.id),
      );
      if (!expectedStage) {
        throw new ConflictException('Este lote já concluiu todas as etapas');
      }
      if (expectedStage.code !== normalizedStage) {
        throw new BadRequestException(
          `A próxima etapa do lote é ${expectedStage.code}`,
        );
      }

      const station = expectedStage.stations[0];
      if (!station) {
        throw new ConflictException(
          `Nenhuma estação ativa configurada para ${expectedStage.code}`,
        );
      }

      const completedAt = dto.completedAt
        ? new Date(dto.completedAt)
        : new Date();
      const startedAt = new Date(
        completedAt.getTime() - dto.runDurationMinutes * 60_000,
      );
      const resultStatus =
        dto.status === 'APPROVED' ? TestStatus.APPROVED : TestStatus.REJECTED;
      const attemptNumber =
        (await transaction.stageResult.count({
          where: {
            batchId: batch.id,
            processStageId: expectedStage.id,
          },
        })) + 1;

      await transaction.stageResult.create({
        data: {
          batchId: batch.id,
          processStageId: expectedStage.id,
          stationId: station.id,
          attemptNumber,
          result: resultStatus,
          processedQuantity: dto.processedQuantity,
          rejectedQuantity: dto.rejectedQuantity,
          startedAt,
          completedAt,
          measurements: dto.notes ? { notes: dto.notes.trim() } : {},
        },
      });

      await transaction.machineEvent.create({
        data: {
          externalEventId: `manual:${normalizedBatch}:${normalizedStage}:${attemptNumber}`,
          stationId: station.id,
          machineState: MachineState.RUNNING,
          occurredAt: completedAt,
          plannedDurationSeconds: Math.round(dto.plannedDurationMinutes * 60),
          runDurationSeconds: Math.round(dto.runDurationMinutes * 60),
          idealCycleTimeSeconds: expectedStage.idealCycleTimeSeconds,
          totalCount: dto.processedQuantity,
          goodCount: dto.processedQuantity - dto.rejectedQuantity,
          payload: {
            source: 'manual',
            batchNumber: normalizedBatch,
            stageCode: normalizedStage,
          },
        },
      });

      const isLastStage = expectedStage.id === stages.at(-1)?.id;
      await transaction.batch.update({
        where: { id: batch.id },
        data: {
          status: isLastStage
            ? ProductionStatus.COMPLETED
            : ProductionStatus.IN_PROGRESS,
          startedAt: batch.startedAt ?? startedAt,
          completedAt: isLastStage ? completedAt : null,
        },
      });

      await transaction.productionOrder.update({
        where: { id: batch.productionOrderId },
        data: {
          status: ProductionStatus.IN_PROGRESS,
          startedAt: batch.productionOrder.startedAt ?? startedAt,
        },
      });

      if (isLastStage) {
        const order = await transaction.productionOrder.findUniqueOrThrow({
          where: { id: batch.productionOrderId },
          include: { batches: true },
        });
        const completedQuantity = order.batches
          .filter((item) => item.status === ProductionStatus.COMPLETED)
          .reduce((sum, item) => sum + item.quantity, 0);
        if (completedQuantity >= order.plannedQuantity) {
          await transaction.productionOrder.update({
            where: { id: order.id },
            data: {
              status: ProductionStatus.COMPLETED,
              completedAt,
            },
          });
        }
      }
    });

    return this.getTraceability(normalizedBatch);
  }

  async getTraceability(batchNumber: string) {
    const normalized = batchNumber.trim().toUpperCase();
    const [batch, stages] = await Promise.all([
      this.prisma.batch.findUnique({
        where: { batchNumber: normalized },
        include: {
          productionOrder: true,
          stageResults: {
            orderBy: { completedAt: 'asc' },
            include: {
              processStage: true,
              station: true,
            },
          },
        },
      }),
      this.prisma.processStage.findMany({
        orderBy: { sequenceOrder: 'asc' },
        include: {
          stations: {
            where: { active: true },
            orderBy: { id: 'asc' },
            take: 1,
          },
        },
      }),
    ]);

    if (!batch) {
      throw new NotFoundException(`Lote ${normalized} não encontrado`);
    }

    const resultByStage = new Map(
      batch.stageResults.map((result) => [result.processStageId, result]),
    );
    const history = stages.map((stage) => {
      const result = resultByStage.get(stage.id);
      const station = result?.station ?? stage.stations[0];
      return {
        stage: {
          code: stage.code,
          name: stage.name,
          shortName: stage.shortName,
          sequence: stage.sequenceOrder,
          stationCode: station?.stationCode ?? 'NÃO CONFIGURADA',
          equipmentType: station?.equipmentType ?? station?.name ?? '',
        },
        status: result?.result ?? 'PENDING',
        timestamp: result?.completedAt.toISOString() ?? null,
        processedQuantity: result?.processedQuantity ?? 0,
        rejectedQuantity: result?.rejectedQuantity ?? 0,
        measurements: result?.measurements ?? {},
      };
    });

    return {
      batch: {
        id: batch.id.toString(),
        number: batch.batchNumber,
        productionOrderId: batch.productionOrderId.toString(),
        quantity: batch.quantity,
        status: batch.status,
        startedAt: batch.startedAt?.toISOString() ?? null,
        completedAt: batch.completedAt?.toISOString(),
      },
      order: {
        id: batch.productionOrder.id.toString(),
        number: batch.productionOrder.orderNumber,
        productCode: batch.productionOrder.productCode,
        productName: batch.productionOrder.productName,
        plannedQuantity: batch.productionOrder.plannedQuantity,
        status: batch.productionOrder.status,
        startedAt: batch.productionOrder.startedAt?.toISOString() ?? null,
      },
      summary: {
        completedStages: batch.stageResults.length,
        totalStages: stages.length,
        rejectedStages: batch.stageResults.filter(
          (result) => result.result === TestStatus.REJECTED,
        ).length,
        finalStatus:
          batch.status !== ProductionStatus.COMPLETED
            ? 'IN_PROGRESS'
            : batch.stageResults.some(
                  (result) => result.result === TestStatus.REJECTED,
                )
              ? 'COMPLETED_WITH_REJECTIONS'
              : 'APPROVED',
      },
      history,
    };
  }

  private isUniqueConstraintError(error: unknown) {
    return Boolean(
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'P2002',
    );
  }
}
