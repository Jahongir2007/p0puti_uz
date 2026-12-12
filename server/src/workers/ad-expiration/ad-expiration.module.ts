import { Module } from '@nestjs/common';
import { AdExpirationService } from './ad-expiration.service.js';
import { DbWarmup } from '../../infrastructure/database/db.warmup.js';
import { MetricsModule } from '../../infrastructure/metrics/metrics.module.js';
import { RabbitMQModule } from '../../infrastructure/rabbitmq/rabbitmq.module.js';

@Module({
  imports: [MetricsModule, RabbitMQModule],
  providers: [AdExpirationService, DbWarmup]
})
export class AdExpirationModule {}
