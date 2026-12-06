import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import type { GameNotice, GameNotifier, GameStreamMessage } from '../../application/ports/game-notifier.port.js';

/** Seconds between heartbeats: below the idle timeout of the proxies in front of the API. */
export const HEARTBEAT_MS = 25_000;

type Channel = { subject: Subject<GameStreamMessage>; sequence: number; listeners: number };

/**
 * The streams of each game, kept in this process (workspace spec 111): enough for one replica of the API. With more
 * than one, each replica would have to learn of the notices of the others, for instance through a Kafka topic.
 */
@Injectable()
export class InMemoryGameNotifier implements GameNotifier, OnModuleDestroy {
  private readonly logger = new Logger(InMemoryGameNotifier.name);
  private readonly channels = new Map<string, Channel>();

  notify(notice: GameNotice): void {
    const channel = this.channels.get(notice.gameId);
    if (!channel) return;
    try {
      channel.sequence += 1;
      channel.subject.next({ id: String(channel.sequence), type: notice.event, data: notice });
    } catch (error) {
      this.logger.error(`Notice ${notice.event} of game ${notice.gameId} not sent: ${String(error)}`);
    }
  }

  stream(gameId: string): Observable<GameStreamMessage> {
    return new Observable<GameStreamMessage>(subscriber => {
      const channel = this.channels.get(gameId) ?? { subject: new Subject<GameStreamMessage>(), sequence: 0, listeners: 0 };
      this.channels.set(gameId, channel);
      channel.listeners += 1;
      // The first message tells the client the stream is open.
      subscriber.next({ type: 'ready', data: {} });
      const subscription = channel.subject.subscribe(subscriber);
      const heartbeat = setInterval(() => subscriber.next({ type: 'ping', data: {} }), HEARTBEAT_MS);
      heartbeat.unref?.();
      return () => {
        clearInterval(heartbeat);
        subscription.unsubscribe();
        channel.listeners -= 1;
        if (channel.listeners <= 0 && this.channels.get(gameId) === channel) this.channels.delete(gameId);
      };
    });
  }

  close(gameId: string): void {
    const channel = this.channels.get(gameId);
    if (!channel) return;
    this.channels.delete(gameId);
    channel.subject.complete();
  }

  /** How many streams a game has open. */
  listeners(gameId: string): number {
    return this.channels.get(gameId)?.listeners ?? 0;
  }

  onModuleDestroy(): void {
    for (const gameId of [...this.channels.keys()]) this.close(gameId);
  }
}
