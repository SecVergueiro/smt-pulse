export type StageCode = 'SMT' | 'SPI' | 'REFLOW' | 'AOI' | 'ICT' | 'FCT';
export type StageStatus = 'APPROVED' | 'REJECTED' | 'PENDING';
export type ProductionStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED';
export type ConnectionState = 'checking' | 'connected' | 'disconnected';

export interface OeeStation {
  stationCode: string;
  stageCode: StageCode;
  eventCount: number;
  totalBoards: number;
  availability: number;
  performance: number;
  quality: number;
  oee: number;
}

export interface OeeResponse {
  generatedAt: string;
  window: string;
  target: number;
  hasData: boolean;
  averageOee: number;
  stations: OeeStation[];
}

export interface RejectionStage {
  stageCode: StageCode;
  stationCode: string;
  rejectedBoards: number;
  inspectedBoards: number;
  rejectionRate: number;
}

export interface RejectionResponse {
  generatedAt: string;
  window: string;
  hasData: boolean;
  stages: RejectionStage[];
}

export interface TraceHistoryItem {
  stage: {
    code: StageCode;
    name: string;
    shortName: string;
    sequence: number;
    stationCode: string;
    equipmentType: string;
  };
  status: StageStatus;
  timestamp: string | null;
  processedQuantity: number;
  rejectedQuantity: number;
  measurements: Record<string, string | number>;
}

export interface TraceabilityResponse {
  batch: {
    id: string;
    number: string;
    productionOrderId: string;
    quantity: number;
    status: ProductionStatus;
    startedAt: string | null;
    completedAt?: string;
  };
  order: {
    id: string;
    number: string;
    productCode: string;
    productName: string;
    plannedQuantity: number;
    status: ProductionStatus;
    startedAt: string | null;
  };
  summary: {
    completedStages: number;
    totalStages: number;
    rejectedStages: number;
    finalStatus: 'IN_PROGRESS' | 'COMPLETED_WITH_REJECTIONS' | 'APPROVED';
  };
  history: TraceHistoryItem[];
}

export interface OperationalContext {
  stages: Array<{
    code: StageCode;
    name: string;
    sequence: number;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    productCode: string;
    productName: string;
    plannedQuantity: number;
    status: ProductionStatus;
    batchCount: number;
  }>;
  batches: Array<{
    id: string;
    batchNumber: string;
    quantity: number;
    status: ProductionStatus;
    orderNumber: string;
    productCode: string;
    completedStages: number;
    totalStages: number;
    nextStage: {
      code: StageCode;
      name: string;
      sequence: number;
    } | null;
  }>;
}

export interface CreateProductionOrderPayload {
  orderNumber: string;
  productCode: string;
  productName: string;
  plannedQuantity: number;
  batchNumber: string;
  batchQuantity: number;
}

export interface RecordStageResultPayload {
  batchNumber: string;
  stageCode: StageCode;
  status: 'APPROVED' | 'REJECTED';
  processedQuantity: number;
  rejectedQuantity: number;
  plannedDurationMinutes: number;
  runDurationMinutes: number;
  notes?: string;
}
