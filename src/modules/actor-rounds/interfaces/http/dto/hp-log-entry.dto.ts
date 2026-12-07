import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { HP_LOG_KINDS } from '../../../domain/value-objects/hp-log-entry.vo.js';
import type { HpBySource, HpLogEntry, HpLogKind } from '../../../domain/value-objects/hp-log-entry.vo.js';

/** A change of the hits of an actor round (spec 013, §1.1). */
@ApiSchema({ description: 'One change of the hits of an actor during a game, and what caused it.' })
export class HpLogEntryDto {
  @ApiProperty({ description: 'Identifier' })
  id: string;

  @ApiProperty({ description: 'Round of the game' })
  round: number;

  @ApiProperty({ required: false, description: '0 before the action phases, 1-4 in them, 5 in the upkeep' })
  phase?: number;

  @ApiProperty({ description: 'Hits applied: negative is damage, positive healing' })
  amount: number;

  @ApiProperty({ description: 'What changed the hits: an attack, a critical, bleeding, healing…', type: String, enum: HP_LOG_KINDS })
  kind: HpLogKind;

  @ApiProperty({ description: 'Identifier of the action', required: false })
  actionId?: string;

  @ApiProperty({ description: 'Identifier of the actor that attacked', required: false })
  attackerId?: string;

  @ApiProperty({ description: 'Name of the actor that attacked', required: false })
  attackerName?: string;

  @ApiProperty({ required: false, description: 'The injury that bleeds or is treated' })
  injuryId?: string;

  @ApiProperty({ description: 'Key of the critical result in its table', required: false, example: 'S-C-91' })
  criticalKey?: string;

  @ApiProperty({ description: 'When it happened' })
  at: string;

  static fromEntity(entity: HpLogEntry): HpLogEntryDto {
    return Object.assign(new HpLogEntryDto(), entity);
  }
}

@ApiSchema({ description: 'Hits an attacker took from an actor.' })
export class HpByAttackerDto {
  @ApiProperty({ description: 'Identifier of the actor that attacked' })
  attackerId: string;

  @ApiProperty({ description: 'Name of the actor that attacked', required: false })
  attackerName?: string;

  @ApiProperty({ description: 'Sum of the hits (negative is damage)' })
  amount: number;
}

/** Totals of a hits log by kind and by attacker (spec 013, §1.1). */
@ApiSchema({ description: 'Hits an actor lost in a game, by what took them.' })
export class HpBySourceDto {
  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' }, description: 'Sum of the hits by kind (only the kinds logged)' })
  byKind: Partial<Record<HpLogKind, number>>;

  @ApiProperty({ description: 'Hits by attacker', type: [HpByAttackerDto] })
  byAttacker: HpByAttackerDto[];

  static fromEntity(entity: HpBySource): HpBySourceDto {
    return Object.assign(new HpBySourceDto(), {
      byKind: { ...entity.byKind },
      byAttacker: entity.byAttacker.map(each => Object.assign(new HpByAttackerDto(), each)),
    });
  }
}
