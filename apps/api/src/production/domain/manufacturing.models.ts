export enum ProcessStageCode {
  SMT = 'SMT',
  SPI = 'SPI',
  REFLOW = 'REFLOW',
  AOI = 'AOI',
  ICT = 'ICT',
  FCT = 'FCT',
}

export type ProductionStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED';
export type TestStatus = 'APPROVED' | 'REJECTED';

export interface ProductionOrder {
  id: string;
  number: string;
  productCode: string;
  productName: string;
  plannedQuantity: number;
  status: ProductionStatus;
  startedAt: string;
}

export interface Batch {
  id: string;
  number: string;
  productionOrderId: string;
  quantity: number;
  status: ProductionStatus;
  startedAt: string;
  completedAt?: string;
}

export interface ProcessStage {
  id: string;
  code: ProcessStageCode;
  name: string;
  shortName: string;
  sequence: number;
  stationCode: string;
  equipmentType: string;
  idealCycleTimeSeconds: number;
  qualityGate: boolean;
}

export interface StageResult {
  id: string;
  batchId: string;
  stageId: string;
  status: TestStatus;
  timestamp: string;
  processedQuantity: number;
  rejectedQuantity: number;
  measurements?: Record<string, string | number>;
}

export interface StationAggregate {
  stationCode: string;
  stageCode: ProcessStageCode | string;
  plannedMinutes: number;
  runMinutes: number;
  idealCycleTimeSeconds: number;
  totalBoards: number;
  goodBoards: number;
}
