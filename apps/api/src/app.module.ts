import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health.controller.js';
import { MetricsModule } from './metrics/metrics.module.js';
import { ProductionModule } from './production/production.module.js';

@Module({
  imports: [DatabaseModule, ProductionModule, MetricsModule],
  controllers: [HealthController],
})
export class AppModule {}
