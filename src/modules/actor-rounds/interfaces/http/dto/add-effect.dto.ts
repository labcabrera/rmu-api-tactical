import { ApiSchema } from '@nestjs/swagger';
import { IsNumber, IsObject, IsOptional, IsString } from 'class-validator';
import { randomUUID } from 'crypto';
import { AddEffectsCommand } from '../../../application/cqrs/commands/add-effects.command.js';
import { ActorRoundEffect } from '../../../domain/value-objects/actor-round-effect.vo.js';

@ApiSchema({ description: 'An effect to add to an actor.' })
export class AddEffectDto {
  constructor(status: string, value?: number, rounds?: number) {
    this.status = status;
    this.value = value;
    this.rounds = rounds;
  }

  @IsString()
  status: string;

  /**
   * For `surprised`, the action points lost: 2, or 1 after a successful Perception (2 when missing). For the AP effects
   * (spec 011): `staggered` AP lost in the phase (1 when missing), `haste`/`speed` extra AP (1-4), `reflexes` (1-3),
   * `adrenal-speed` (2 or 4), `hold` AP lost (3 when missing), `distraction` (1-3), `ap-cap` the most AP of the round,
   * `manual` AP added (positive) or taken (negative). For `frenzy` (spec 040), 1 (frenzy, when missing) or 2 (greater).
   */
  @IsOptional()
  @IsNumber()
  value: number | undefined;

  @IsOptional()
  @IsNumber()
  rounds: number | undefined;

  /** Actor the effect refers to (workspace spec 076): the foe of `aiming`, `critical-reroll` or `precision`. */
  @IsOptional()
  @IsString()
  targetActorId?: string;

  /**
   * Data of the effect (workspace spec 076): `{ itemId }` for `aiming`, `{ kind: 'offense' | 'defense' }` for
   * `critical-reroll` and `{ obPenalty }` for `precision`.
   */
  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;

  static toCommand(id: string, dto: AddEffectDto, userId: string, userRoles: string[]): AddEffectsCommand {
    const effect = new ActorRoundEffect(randomUUID(), dto.status, dto.value, dto.rounds);
    if (dto.targetActorId) effect.targetActorId = dto.targetActorId;
    if (dto.data) effect.data = { ...dto.data };
    const effects = [effect];
    return new AddEffectsCommand(id, 0, effects, undefined, userId, userRoles);
  }
}
