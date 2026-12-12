import { Module } from '@nestjs/common';
import { TelegramWorker } from './telegram.service.js';
import { RabbitMQModule } from '../../infrastructure/rabbitmq/rabbitmq.module.js';
import { MetricsModule } from '../../infrastructure/metrics/metrics.module.js';
import { TelegramBotModule } from '../../telegram/telegram-bot.module.js';
import { GroupPostWorker } from './group-post.service.js';

@Module({
  providers: [TelegramWorker, GroupPostWorker],
  imports: [RabbitMQModule, MetricsModule, TelegramBotModule]
})
export class TelegramWorkerModule {}
