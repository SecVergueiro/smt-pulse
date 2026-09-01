import { Module } from '@nestjs/common';
import { ProductionModule } from '../production/production.module.js';
import { MetricsController } from './metrics.controller.js';
import { MetricsService } from './metrics.service.js';

@Module({
  imports: [ProductionModule],
  controllers: [MetricsController],
  providers: [MetricsService],
})
export class MetricsModule {}
