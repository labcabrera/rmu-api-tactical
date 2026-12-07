import { type CallHandler, type ExecutionContext, Inject, Injectable, type NestInterceptor } from '@nestjs/common';
import { type Observable, tap } from 'rxjs';
import { GAME_NOTIFIER, type GameNotifier } from '../../application/ports/game-notifier.port.js';
import type { AuthenticatedRequest } from './authenticated-request.js';
import { noticeFor, type NoticeTarget } from './game-notice.js';

export type NoticeRequest = AuthenticatedRequest & { noticeTarget?: NoticeTarget };

/** Header a browser tab identifies itself with, to ignore the notices of its own writes. */
export const CLIENT_HEADER = 'x-rmu-client';

/**
 * After every write that ends well, tells the open streams of its game (workspace spec 111). At the HTTP edge, like the
 * access guards, because that is where the user is known and where every way of changing a game goes through; what
 * the API changes on its own (the actions that go on when a phase starts) is covered by the notice of that write.
 */
@Injectable()
export class GameNoticeInterceptor implements NestInterceptor {
  constructor(@Inject(GAME_NOTIFIER) private readonly notifier: GameNotifier) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<NoticeRequest>();
    if (request.method === 'GET') return next.handle();
    return next.handle().pipe(
      tap(response => {
        const draft = noticeFor(request.method, request.path, response, request.noticeTarget);
        if (!draft) return;
        const user = request.user;
        const header = request.headers[CLIENT_HEADER];
        this.notifier.notify({
          ...draft,
          at: new Date().toISOString(),
          by: user?.id ? { userId: user.id, name: user.username ?? user.name ?? null } : null,
          client: typeof header === 'string' && header ? header.slice(0, 64) : null,
        });
        if (draft.event === 'game.deleted') this.notifier.close(draft.gameId);
      }),
    );
  }
}
