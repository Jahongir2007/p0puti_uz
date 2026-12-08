import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module.js';
import { UserModule } from './user/user.module.js';
import { VehicleModule } from './vehicle/vehicle.module.js';
import { AdModule } from './ad/ad.module.js';
import { RabbitMQModule } from './infrastructure/rabbitmq/rabbitmq.module.js';
import { MetricsModule } from './infrastructure/metrics/metrics.module.js';
import { DbWarmup } from './infrastructure/database/db.warmup.js';
import { validateEnv } from './config/env.validation.js';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { whoIsAsking } from './infrastructure/throttle/who-is-asking.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv
    }),
    AuthModule,
    UserModule,
    VehicleModule,
    AdModule,
    RabbitMQModule,
    MetricsModule,
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 100 }],
      getTracker: whoIsAsking,
    }),
  ],
  controllers: [AppController],
  providers: [AppService, DbWarmup, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
