import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { StationAggregate } from '../production/domain/manufacturing.models.js';

export interface OeeFactors {
  availability: number;
  performance: number;
  quality: number;
  oee: number;
}

@Injectable()
export class MetricsService {
  private readonly windowHours = 8;

  constructor(private readonly prisma: PrismaService) {}

  async getOee() {
    const windowStart = this.getWindowStart();
    const stations = await this.prisma.station.findMany({
      where: { active: true },
      orderBy: { processStage: { sequenceOrder: 'asc' } },
      include: {
        processStage: true,
        machineEvents: {
          where: { occurredAt: { gte: windowStart } },
          orderBy: { occurredAt: 'asc' },
        },
      },
    });

    const stationMetrics = stations.map((station) => {
      const aggregate: StationAggregate = {
        stationCode: station.stationCode,
        stageCode: station.processStage.code,
        plannedMinutes:
          station.machineEvents.reduce(
            (sum, event) => sum + event.plannedDurationSeconds,
            0,
          ) / 60,
        runMinutes:
          station.machineEvents.reduce(
            (sum, event) => sum + event.runDurationSeconds,
            0,
          ) / 60,
        idealCycleTimeSeconds: Number(
          station.processStage.idealCycleTimeSeconds,
        ),
        totalBoards: station.machineEvents.reduce(
          (sum, event) => sum + event.totalCount,
          0,
        ),
        goodBoards: station.machineEvents.reduce(
          (sum, event) => sum + event.goodCount,
          0,
        ),
      };

      return {
        stationCode: aggregate.stationCode,
        stageCode: aggregate.stageCode,
        eventCount: station.machineEvents.length,
        totalBoards: aggregate.totalBoards,
        ...this.calculateOee(aggregate),
      };
    });
    const stationsWithData = stationMetrics.filter(
      (station) => station.eventCount > 0,
    );
    const averageOee = stationsWithData.length
      ? stationsWithData.reduce((sum, station) => sum + station.oee, 0) /
        stationsWithData.length
      : 0;

    return {
      generatedAt: new Date().toISOString(),
      window: `LAST_${this.windowHours}_HOURS`,
      target: 0.85,
      hasData: stationsWithData.length > 0,
      averageOee: this.round(averageOee),
      stations: stationMetrics,
    };
  }

  async getRejectionRates() {
    const windowStart = this.getWindowStart();
    const stages = await this.prisma.processStage.findMany({
      where: { qualityGate: true },
      orderBy: { sequenceOrder: 'asc' },
      include: {
        stations: {
          where: { active: true },
          orderBy: { id: 'asc' },
          take: 1,
        },
        stageResults: {
          where: { completedAt: { gte: windowStart } },
          select: {
            processedQuantity: true,
            rejectedQuantity: true,
          },
        },
      },
    });

    const result = stages.map((stage) => {
      const inspectedBoards = stage.stageResults.reduce(
        (sum, item) => sum + item.processedQuantity,
        0,
      );
      const rejectedBoards = stage.stageResults.reduce(
        (sum, item) => sum + item.rejectedQuantity,
        0,
      );

      return {
        stageCode: stage.code,
        stationCode: stage.stations[0]?.stationCode ?? 'NÃO CONFIGURADA',
        rejectedBoards,
        inspectedBoards,
        rejectionRate: inspectedBoards
          ? this.round(rejectedBoards / inspectedBoards)
          : 0,
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      window: `LAST_${this.windowHours}_HOURS`,
      hasData: result.some((stage) => stage.inspectedBoards > 0),
      stages: result,
    };
  }

  calculateOee(aggregate: StationAggregate): OeeFactors {
    const availability = aggregate.plannedMinutes
      ? Math.min(1, aggregate.runMinutes / aggregate.plannedMinutes)
      : 0;
    const performance = aggregate.runMinutes
      ? Math.min(
          1,
          (aggregate.idealCycleTimeSeconds * aggregate.totalBoards) /
            (aggregate.runMinutes * 60),
        )
      : 0;
    const quality = aggregate.totalBoards
      ? aggregate.goodBoards / aggregate.totalBoards
      : 0;

    return {
      availability: this.round(availability),
      performance: this.round(performance),
      quality: this.round(quality),
      oee: this.round(availability * performance * quality),
    };
  }

  private getWindowStart() {
    return new Date(Date.now() - this.windowHours * 60 * 60 * 1_000);
  }

  private round(value: number) {
    return Math.round(value * 10_000) / 10_000;
  }
}
