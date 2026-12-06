import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { InjuryPoisonDto } from './poison.dto.js';
import type { ActorRoundSnapshot } from '../../../domain/aggregates/actor-round-props.js';
import type {
  BleedingControl,
  BodyLocation,
  BodySide,
  Injury,
  InjuryFlag,
  InjuryLimits,
  InjuryRecovery,
  InjuryReopenOn,
  InjuryTourniquet,
  TreatmentInProgress,
  InjurySeverity,
  InjurySource,
  InjuryStatus,
  InjuryTreatment,
  InjuryType,
} from '../../../domain/value-objects/injury.vo.js';

/** An injury of the actor (spec 013, §1), the model shared with the strategic API. */
@ApiSchema({ description: 'An injury of an actor.' })
export class InjuryDto {
  @ApiProperty({ description: 'Stable uuid, shared with the strategic character' })
  id: string;

  @ApiProperty({
    description: 'Type of injury',
    type: String,
    enum: ['bone', 'cut-burn', 'muscle-tendon', 'organ', 'poison-disease', 'skin-tissue', 'unknown'],
  })
  type: InjuryType;

  @ApiProperty({ description: 'Severity', type: String, enum: ['light', 'medium', 'severe'] })
  severity: InjurySeverity;

  @ApiProperty({ description: 'Part of the body', type: String, enum: ['head', 'chest', 'abdomen', 'arm', 'leg'], required: false })
  location?: BodyLocation;

  @ApiProperty({ description: 'Side of the body: left or right', type: String, enum: ['left', 'right'], required: false })
  side?: BodySide;

  @ApiProperty({ description: 'Current penalty (0 or negative)' })
  penalty: number;

  @ApiProperty({ description: 'Penalty when the injury was taken' })
  initialPenalty: number;

  @ApiProperty({ description: 'Hits per round; 0 or missing when stopped', required: false })
  bleeding?: number;

  @ApiProperty({
    description: 'How its bleeding is controlled',
    type: String,
    enum: ['pressure', 'stitches', 'tourniquet', 'cauterized', 'magic'],
    required: false,
  })
  bleedingControl?: BleedingControl;

  @ApiProperty({ description: 'Marks of the injury', type: [String], required: false })
  flags?: InjuryFlag[];

  @ApiProperty({ description: 'Description of the injury', required: false })
  description?: string;

  @ApiProperty({ description: 'Origin: kind, game, action, round, attacker and critical key', type: Object })
  source: InjurySource;

  @ApiProperty({ description: 'Treatments, oldest first', type: [Object] })
  treatments: InjuryTreatment[];

  @ApiProperty({ description: 'How it recovers after the game', type: Object, required: false })
  recovery?: InjuryRecovery;

  @ApiProperty({ description: 'Whether it never heals', type: Object, required: false })
  permanent?: { penalty: number; roll?: number };

  @ApiProperty({ type: InjuryPoisonDto, required: false, description: 'A poisoning' })
  poison?: InjuryPoisonDto;

  @ApiProperty({ description: 'State of the injury', type: String, enum: ['active', 'recovering', 'permanent', 'healed'] })
  status: InjuryStatus;

  @ApiProperty({ description: 'When it was created' })
  createdAt: string;

  @ApiProperty({ description: 'When it last changed', required: false })
  updatedAt?: string;

  @ApiProperty({ description: 'When it healed', required: false })
  healedAt?: string;

  @ApiProperty({
    type: Object,
    required: false,
    nullable: true,
    description: 'Limits of a splint or cast, `{pace?, limbUnusable?, maneuverPenaltyFactor?}`',
  })
  limits?: InjuryLimits | null;

  @ApiProperty({
    type: String,
    enum: ['exertion', 'failed-roll'],
    required: false,
    nullable: true,
    description: 'What opens a treated injury again',
  })
  reopenOn?: InjuryReopenOn | null;

  @ApiProperty({ type: Number, required: false, nullable: true, description: 'Bleeding it takes again when it reopens' })
  reopenBleeding?: number | null;

  @ApiProperty({
    type: Object,
    required: false,
    nullable: true,
    description: 'Tourniquet of the injury: `{tightSince, loosenedAt, bleeding}` (rounds)',
  })
  tourniquet?: InjuryTourniquet | null;

  @ApiProperty({ type: Object, required: false, nullable: true, description: 'The treatment of a medical action in progress' })
  treatmentInProgress?: TreatmentInProgress | null;

  static fromEntity(entity: Injury): InjuryDto {
    const dto = Object.assign(new InjuryDto(), entity, { treatments: [...(entity.treatments || [])] });
    if (entity.poison) dto.poison = InjuryPoisonDto.fromEntity(entity.poison);
    return dto;
  }
}

@ApiSchema({ description: 'State of an actor before a change, to undo it.' })
export class ActorRoundSnapshotDto {
  @ApiProperty({ description: 'Hits of the character when it joined the game' })
  hp: number;

  @ApiProperty({ type: [String], description: 'Injuries it brought' })
  injuryIds: string[];

  @ApiProperty({ type: [String], description: 'Unresolved conditions it brought' })
  conditionIds: string[];

  @ApiProperty({ required: false, description: 'Fatigue penalty points it brought, 0-50' })
  fatigue?: number;

  static fromEntity(entity: ActorRoundSnapshot): ActorRoundSnapshotDto {
    return Object.assign(new ActorRoundSnapshotDto(), entity);
  }
}
