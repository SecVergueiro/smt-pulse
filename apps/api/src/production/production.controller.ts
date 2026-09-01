import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CreateProductionOrderDto } from './dto/create-production-order.dto.js';
import { RecordStageResultDto } from './dto/record-stage-result.dto.js';
import { ProductionService } from './production.service.js';

@Controller()
export class ProductionController {
  constructor(private readonly productionService: ProductionService) {}

  @Get('process-stages')
  listStages() {
    return this.productionService.listStages();
  }

  @Get('operations/context')
  getOperationalContext() {
    return this.productionService.getOperationalContext();
  }

  @Post('production-orders')
  createProductionOrder(@Body() dto: CreateProductionOrderDto) {
    return this.productionService.createProductionOrder(dto);
  }

  @Post('stage-results')
  recordStageResult(@Body() dto: RecordStageResultDto) {
    return this.productionService.recordStageResult(dto);
  }

  @Get('batches/:batchNumber/traceability')
  getTraceability(@Param('batchNumber') batchNumber: string) {
    return this.productionService.getTraceability(batchNumber);
  }
}
