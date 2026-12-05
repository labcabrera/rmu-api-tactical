import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { CqrsModule } from '@nestjs/cqrs';
import { TerminusModule } from '@nestjs/terminus';

import { AuthModule } from './infrastructure/security/auth.module.js';
import { RsqlParser } from './infrastructure/db/rsql-parser.js';
import { HttpClient } from './infrastructure/http/http-client.js';
import { HttpThrottlerGuard } from './infrastructure/http/http-throttler.guard.js';
import { DOMAIN_EVENT_PUBLISHER } from './application/ports/domain-event-publisher.port.js';
import { KafkaDomainEventPublisher } from './infrastructure/messaging/kafka.domain-event.publisher.js';
import { KafkaProducerService } from './infrastructure/messaging/kafka-producer.service.js';
import { GAME_NOTIFIER } from './application/ports/game-notifier.port.js';
import { InMemoryGameNotifier } from './infrastructure/live/in-memory-game-notifier.js';
import { GameNoticeInterceptor } from './interfaces/http/game-notice.interceptor.js';
import { HealthController } from './interfaces/http/health.controller.js';
import { InfoController } from './interfaces/http/info.controller.js';

@Module({
  imports: [
    TerminusModule,
    CqrsModule,
    ConfigModule,
    AuthModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const limit = config.get<number>('RMU_THROTTLE_LIMIT')!;
        // Requests per client IP and window; 0 turns the limit off.
        return { throttlers: [{ limit, ttl: config.get<number>('RMU_THROTTLE_TTL_MS')! }], skipIf: () => limit === 0 };
      },
    }),
  ],
  controllers: [HealthController, InfoController],
  providers: [
    { provide: APP_GUARD, useClass: HttpThrottlerGuard },
    RsqlParser,
    HttpClient,
    KafkaProducerService,
    { provide: DOMAIN_EVENT_PUBLISHER, useClass: KafkaDomainEventPublisher },
    // Workspace spec 111: the live streams of the games, told of every write by the interceptor.
    InMemoryGameNotifier,
    { provide: GAME_NOTIFIER, useExisting: InMemoryGameNotifier },
    { provide: APP_INTERCEPTOR, useClass: GameNoticeInterceptor },
  ],
  exports: [RsqlParser, HttpClient, KafkaProducerService, DOMAIN_EVENT_PUBLISHER, GAME_NOTIFIER],
})
export class SharedModule {}
