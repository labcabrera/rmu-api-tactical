import { TemporaryModifierDto } from '../../../../actor-rounds/interfaces/http/dto/temporary-modifier.dto.js';
import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { DIFFICULTY_MAP, type Difficulty } from '../../../../actions/domain/value-objects/difficulty.vo.js';
import { ActorRoundDto } from '../../../../actor-rounds/interfaces/http/dto/actor-round.dto.js';
import type { ActorCheckResult, GroupCheckResult, LeaderCheckRoll } from '../../../application/cqrs/group-check.result.js';
import type { Leader } from '../../../application/services/group-check.service.js';
import { ResistanceModifierDto } from './resistance-roll.dto.js';

const DIFFICULTIES = [...DIFFICULTY_MAP.keys()];

@ApiSchema({ description: 'The actors a group check is for: a side or a list.' })
export class GroupSelectionDto {
  @ApiProperty({ type: [String], required: false, description: 'Every actor of these factions' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  factionIds?: string[];

  @ApiProperty({ type: [String], required: false, description: 'And these actors' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  actorIds?: string[];
}

@ApiSchema({ description: 'The leader of a group check.' })
export class LeaderRequestDto {
  @ApiProperty({ description: 'Identifier of the actor' })
  @IsString()
  actorId: string;

  @ApiProperty({ required: false, default: true, description: 'The followers acknowledge the leader and know it is present' })
  @IsOptional()
  @IsBoolean()
  recognized?: boolean;

  @ApiProperty({ required: false, description: 'Leadership ranks of a leader without a sheet (NPC)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  leadershipRanks?: number;

  @ApiProperty({ required: false, description: 'Leadership bonus of a leader without a sheet (NPC)' })
  @IsOptional()
  @IsNumber()
  leadershipBonus?: number;
}

export class GroupCheckDto {
  @ApiProperty({ type: GroupSelectionDto, required: false, description: 'Who takes the check; by default the faction of the leader' })
  @IsOptional()
  @ValidateNested()
  @Type(() => GroupSelectionDto)
  group?: GroupSelectionDto;

  @ApiProperty({ type: [ResistanceModifierDto], required: false, description: 'Other modifiers of the game master' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ResistanceModifierDto)
  modifiers?: ResistanceModifierDto[];
}

@ApiSchema({ description: 'A fear check of a group.' })
export class FearCheckDto extends GroupCheckDto {
  @ApiProperty({ type: LeaderRequestDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => LeaderRequestDto)
  leader?: LeaderRequestDto;

  @ApiProperty({ required: false, description: 'Fright level (attack level of the RRs)', example: 5 })
  @IsOptional()
  @IsInt()
  @Min(0)
  frightLevel?: number;

  @ApiProperty({
    required: false,
    description: 'Actor (an NPC) whose fright level is the attack level when frightLevel is missing',
  })
  @IsOptional()
  @IsString()
  frightSourceActorId?: string;

  @ApiProperty({ required: false, description: 'Added to the fright level of frightSourceActorId (+3, +5)', example: 3 })
  @IsOptional()
  @IsInt()
  frightLevelModifier?: number;

  @ApiProperty({ required: false, description: 'Actor whose Intimidation ranks are the attack level' })
  @IsOptional()
  @IsString()
  intimidatorActorId?: string;

  @ApiProperty({ required: false, description: 'Intimidation ranks of an intimidating actor without a sheet (NPC)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  intimidationRanks?: number;

  @ApiProperty({ required: false, type: Object, additionalProperties: { type: 'number' }, description: 'Roll by actor id' })
  @IsOptional()
  @IsObject()
  rolls?: Record<string, number>;

  @ApiProperty({ required: false, type: Object, additionalProperties: { type: 'number' }, description: 'Fear RR bonus by actor id' })
  @IsOptional()
  @IsObject()
  bonuses?: Record<string, number>;

  @ApiProperty({ required: false, description: 'The fear-check-suggested alert the check answers' })
  @IsOptional()
  @IsString()
  alertId?: string;
}

@ApiSchema({ description: 'A roll of the leader of a group.' })
export class LeaderRollDto extends GroupCheckDto {
  @ApiProperty({ type: LeaderRequestDto })
  @ValidateNested()
  @Type(() => LeaderRequestDto)
  leader: LeaderRequestDto;

  @ApiProperty({ required: false, description: 'Open-ended roll of the leader; rolled by the server when missing' })
  @IsOptional()
  @IsNumber()
  roll?: number;

  @ApiProperty({ required: false, description: 'First roll of the open-ended one when it differs from roll (66: unusual event)' })
  @IsOptional()
  @IsInt()
  unmodifiedRoll?: number;
}

@ApiSchema({ description: 'A morale check of a group.' })
export class MoraleCheckDto extends LeaderRollDto {
  @ApiProperty({ required: false, enum: DIFFICULTIES, default: 'm', description: 'How reasonable the command looks' })
  @IsOptional()
  @IsIn(DIFFICULTIES)
  difficulty?: Difficulty;

  @ApiProperty({ required: false, type: Object, additionalProperties: { type: 'number' }, description: 'Fear RR bonus by actor id' })
  @IsOptional()
  @IsObject()
  bonuses?: Record<string, number>;
}

@ApiSchema({ description: 'The leader of a group and what it brings to a check.' })
export class LeaderDto {
  @ApiProperty({ description: 'Identifier of the actor' })
  actorId: string;

  @ApiProperty({ description: 'Identifier of the actor round' })
  actorRoundId: string;

  @ApiProperty({ description: 'Whether the group recognizes the leader' })
  recognized: boolean;

  @ApiProperty({ description: 'Ranks of the leader in leadership' })
  leadershipRanks: number;

  @ApiProperty({ description: 'Leadership bonus of the leader' })
  leadershipBonus: number;

  @ApiProperty({ description: 'Tier of the leader in the Look of Eagles talent' })
  lookOfEaglesTier: number;

  @ApiProperty({ description: 'Added to the fear RRs of the followers' })
  fearRrBonus: number;

  static from(leader: Leader): LeaderDto {
    const { actorRound, ...rest } = leader;
    return { actorId: actorRound.actorId, actorRoundId: actorRound.id, ...rest };
  }
}

@ApiSchema({ description: 'The unusual event a leader roll caused.' })
export class UnusualEventDto {
  @ApiProperty({ description: 'The roll' })
  roll: number;

  @ApiProperty({ description: 'Outcome key (misunderstands-order, leader-fired-up...)' })
  outcome: string;

  @ApiProperty({ description: 'Bonus the leader gives to fear resistance', required: false })
  leaderFearRrBonus?: number;

  @ApiProperty({ description: 'Hits the leader takes', required: false })
  leaderHits?: number;

  @ApiProperty({ description: 'Days it lasts', required: false })
  durationDays?: number;
}

@ApiSchema({ description: 'The roll of a leader.' })
export class LeaderCheckRollDto {
  @ApiProperty({ description: 'The roll' })
  roll: number;

  @ApiProperty({ description: 'Whether the API rolled the dice' })
  rolledByServer: boolean;

  @ApiProperty({ description: 'Modifiers that make up the total', type: [ResistanceModifierDto] })
  breakdown: ResistanceModifierDto[];

  @ApiProperty({ description: 'Total of the roll with its modifiers' })
  total: number;

  @ApiProperty({ required: false, description: 'Result key of the table (absolute-failure...)' })
  result?: string;

  @ApiProperty({ type: UnusualEventDto, required: false })
  unusualEvent?: UnusualEventDto;

  static from(roll: LeaderCheckRoll): LeaderCheckRollDto {
    return { ...roll };
  }
}

@ApiSchema({ description: 'Result of a group check for one actor.' })
export class ActorCheckResultDto {
  @ApiProperty({ description: 'Identifier of the actor' })
  actorId: string;

  @ApiProperty({ description: 'Identifier of the actor round' })
  actorRoundId: string;

  @ApiProperty({ description: 'Name of the actor' })
  actorName: string;

  @ApiProperty({ description: 'Identifier of the faction' })
  factionId: string;

  @ApiProperty({ description: 'What the check left the actor in', enum: ['skipped', 'resisted', 'afraid', 'follower'] })
  status: string;

  @ApiProperty({ description: 'The roll', required: false })
  roll?: number;

  @ApiProperty({ description: 'Whether the API rolled the dice', required: false })
  rolledByServer?: boolean;

  @ApiProperty({ description: 'Bonus of the actor', required: false })
  bonus?: number;

  @ApiProperty({ description: 'Modifiers that make up the total', type: [ResistanceModifierDto], required: false })
  breakdown?: ResistanceModifierDto[];

  @ApiProperty({ description: 'Total of the roll with its modifiers', required: false })
  total?: number;

  @ApiProperty({ description: 'Total needed to succeed', required: false })
  required?: number;

  @ApiProperty({ description: 'How much the roll failed by', required: false })
  failure?: number;

  @ApiProperty({ description: 'Severity', required: false, enum: ['mild', 'moderate', 'severe', 'extreme'] })
  severity?: string;

  @ApiProperty({ required: false, description: 'Fear effect before the check (fear-balk...)' })
  previousEffect?: string;

  @ApiProperty({ required: false, description: 'Fear effect after the check' })
  effect?: string;

  @ApiProperty({ type: [String], description: 'no-attacks for routed and broken actors' })
  restrictions: string[];

  @ApiProperty({ type: [String], description: 'no-fear-rr-bonus...' })
  warnings: string[];

  static from(result: ActorCheckResult): ActorCheckResultDto {
    return { ...result };
  }
}

@ApiSchema({ description: 'Result of a fear, morale or rally check of a group.' })
export class GroupCheckResultDto {
  @ApiProperty({ description: 'Check made: fear, morale or rally', enum: ['fear', 'morale', 'rally'] })
  kind: string;

  @ApiProperty({ description: 'Identifier of the game' })
  gameId: string;

  @ApiProperty({ description: 'Round of the game' })
  round: number;

  @ApiProperty({ type: LeaderDto, required: false })
  leader?: LeaderDto;

  @ApiProperty({ description: 'Fright level', required: false })
  frightLevel?: number;

  @ApiProperty({ type: LeaderCheckRollDto, required: false })
  leaderRoll?: LeaderCheckRollDto;

  @ApiProperty({ required: false, description: 'Morale: refuses-hostile|refuses|needs-clarification|obeys|inspired...' })
  outcome?: string;

  @ApiProperty({ description: 'Modifier the check leaves on morale', required: false })
  moraleModifier?: number;

  @ApiProperty({ description: 'Days that modifier lasts', required: false })
  moraleModifierDays?: number;

  @ApiProperty({ type: [TemporaryModifierDto], required: false, description: 'Temporary modifiers given to the leader' })
  temporaryModifiers?: TemporaryModifierDto[];

  @ApiProperty({ required: false, description: 'Rally: severity steps (negative calms)' })
  fearSeverityChange?: number;

  @ApiProperty({ description: 'Result by actor', type: [ActorCheckResultDto] })
  actors: ActorCheckResultDto[];

  @ApiProperty({ type: [ActorRoundDto], description: 'Actor rounds written by the check' })
  actorRounds: ActorRoundDto[];

  static from(result: GroupCheckResult): GroupCheckResultDto {
    return {
      ...result,
      leader: result.leader ? LeaderDto.from(result.leader) : undefined,
      leaderRoll: result.leaderRoll ? LeaderCheckRollDto.from(result.leaderRoll) : undefined,
      actors: result.actors.map(actor => ActorCheckResultDto.from(actor)),
      actorRounds: result.actorRounds.map(round => ActorRoundDto.fromEntity(round)),
    };
  }
}
