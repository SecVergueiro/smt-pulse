import { Controller, Get } from '@nestjs/common';
import { MetricsService } from './metrics.service.js';

@Controller()
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get('oee')
  getOee() {
    return this.metricsService.getOee();
  }

  @Get('quality/rejections')
  getRejectionRates() {
    return this.metricsService.getRejectionRates();
  }
}
