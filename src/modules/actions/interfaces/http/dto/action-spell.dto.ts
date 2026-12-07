import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import type { SpellPreview } from '../../../application/cqrs/handlers/spell.handlers.js';
import {
  type ActionSpell,
  type ActionSpellOptions,
  SPELL_ARMORS,
  SPELL_HANDS,
  SPELL_HELMETS,
  SPELL_REALMS,
  SPELL_VOICES,
  type SpellArmor,
  type SpellHands,
  type SpellHelmet,
  type SpellRealm,
  type SpellTargetConditions,
  type SpellVoice,
} from '../../../domain/value-objects/action-spell.vo.js';
import { KeyValueModifierDto } from './key-value-modifier.dto.js';
import { SkippedRuleDto } from './skipped-rule.dto.js';

@ApiSchema({ description: 'How a spell is cast: what the caster has free and what it adds.' })
export class SpellOptionsDto implements Partial<ActionSpellOptions> {
  @ApiProperty({ description: 'Cast subtly (Table 4-2 subtlety for the spell type)', required: false })
  @IsOptional()
  @IsBoolean()
  subtle?: boolean;

  @ApiProperty({ description: 'Hands the caster has free', type: String, enum: SPELL_HANDS, required: false, example: 'two' })
  @IsOptional()
  @IsIn(SPELL_HANDS)
  hands?: SpellHands;

  @ApiProperty({ description: 'How the caster can speak', type: String, enum: SPELL_VOICES, required: false, example: 'normal' })
  @IsOptional()
  @IsIn(SPELL_VOICES)
  voice?: SpellVoice;

  @ApiProperty({ description: 'Helmet the caster wears', type: String, enum: SPELL_HELMETS, required: false, example: 'none' })
  @IsOptional()
  @IsIn(SPELL_HELMETS)
  helmet?: SpellHelmet;

  @ApiProperty({ description: 'Armor the caster wears', type: String, enum: SPELL_ARMORS, required: false, example: 'none' })
  @IsOptional()
  @IsIn(SPELL_ARMORS)
  armor?: SpellArmor;

  @ApiProperty({ description: 'Encumbrance percent of the armor', required: false, example: 10 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  armorEncumbrance?: number;

  @ApiProperty({ description: 'Rounds of preparation (+10 each, up to +20)', required: false, example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  preparationRounds?: number;

  @ApiProperty({ description: 'Modifier of the game master', required: false, example: 0 })
  @IsOptional()
  @IsNumber()
  customBonus?: number;

  @ApiProperty({ description: 'Why the custom bonus applies', required: false })
  @IsOptional()
  @IsString()
  customBonusNote?: string;
}

@ApiSchema({ description: 'The casting roll of a spell.' })
export class RollSpellDto {
  @ApiProperty({ type: SpellOptionsDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => SpellOptionsDto)
  @IsObject()
  options?: SpellOptionsDto;

  @ApiProperty({ description: 'Open-ended roll', example: 72 })
  @IsNumber()
  roll: number;

  @ApiProperty({ description: 'First die, unmodified (a natural 01 or 66 of Terrible Luck or Spasm)', required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  unmodified?: number;

  @ApiProperty({
    description: 'Every die of the open-ended roll: checked with the roll profile of the caster (err-roll-open-ended-invalid)',
    required: false,
    type: [Number],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsInt({ each: true })
  dice?: number[];

  @ApiProperty({
    description: 'Spasm: rounds of the spasm of a natural 66 (d10); rolled by the API when left out',
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  spasmRounds?: number;
}

@ApiSchema({ description: 'The choices to preview a cast with.' })
export class PreviewSpellDto {
  @ApiProperty({ type: SpellOptionsDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => SpellOptionsDto)
  @IsObject()
  options?: SpellOptionsDto;
}

@ApiSchema({ description: 'The failure roll of a cast.' })
export class RollSpellFailureDto {
  @ApiProperty({ description: 'Open-ended roll', example: 42 })
  @IsNumber()
  roll: number;

  @ApiProperty({ type: String, enum: SPELL_REALMS, required: false, description: 'Table of a hybrid list' })
  @IsOptional()
  @IsIn(SPELL_REALMS)
  realm?: SpellRealm;
}

@ApiSchema({ description: 'The state of a target that modifies its resistance to a spell.' })
export class SpellTargetConditionsDto implements SpellTargetConditions {
  @ApiProperty({ description: 'Whether the target accepts the spell', required: false })
  @IsOptional()
  @IsBoolean()
  willing?: boolean;

  @ApiProperty({ description: 'Whether the target is surprised or stunned', required: false })
  @IsOptional()
  @IsBoolean()
  surprisedOrStunned?: boolean;

  @ApiProperty({ description: 'Cover of the target', type: String, enum: ['none', 'partial', 'full'], required: false })
  @IsOptional()
  @IsIn(['none', 'partial', 'full'])
  cover?: 'none' | 'partial' | 'full';

  @ApiProperty({ description: 'Armor the target wears', type: String, enum: ['none', 'organic', 'metal'], required: false })
  @IsOptional()
  @IsIn(['none', 'organic', 'metal'])
  armor?: 'none' | 'organic' | 'metal';

  @ApiProperty({ description: 'Helmet the target wears', type: String, enum: ['none', 'organic', 'metal'], required: false })
  @IsOptional()
  @IsIn(['none', 'organic', 'metal'])
  helmet?: 'none' | 'organic' | 'metal';

  @ApiProperty({ description: 'Distance to the target', type: String, enum: ['touch', 'close', 'normal', 'far'], required: false })
  @IsOptional()
  @IsIn(['touch', 'close', 'normal', 'far'])
  range?: 'touch' | 'close' | 'normal' | 'far';
}

@ApiSchema({ description: 'The resistance roll of a target of a spell.' })
export class SpellTargetRollDto {
  @ApiProperty({ description: 'Identifier of the actor' })
  @IsString()
  actorId: string;

  @ApiProperty({ description: 'Open-ended roll; not needed by a willing target of a Utility spell', required: false })
  @IsOptional()
  @IsNumber()
  roll?: number;

  @ApiProperty({ type: SpellTargetConditionsDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => SpellTargetConditionsDto)
  @IsObject()
  conditions?: SpellTargetConditionsDto;

  @ApiProperty({ description: 'RR bonus of a target without a sheet (NPC)', required: false })
  @IsOptional()
  @IsNumber()
  bonus?: number;
}

@ApiSchema({ description: 'The resistance rolls of the targets of a spell.' })
export class ResolveSpellResistanceDto {
  @ApiProperty({ description: 'Resistance rolls of the targets', type: [SpellTargetRollDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SpellTargetRollDto)
  targets: SpellTargetRollDto[];
}

@ApiSchema({ description: 'Data to apply a cast.' })
export class ApplySpellDto {
  @ApiProperty({
    description:
      'Power points to spend; the spell or the failure result gives them by default (halved or none with Power Recycling ' +
      'on a failure or no-effect)',
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  powerPoints?: number;
}

@ApiSchema({ description: 'The casting roll a cast would have.' })
export class SpellPreviewDto {
  @ApiProperty({ description: 'Modifiers of the roll', type: [KeyValueModifierDto] })
  modifiers: KeyValueModifierDto[];

  @ApiProperty({ description: 'Sum of the modifiers: the SCR is the roll plus this', example: 18 })
  bonus: number;

  @ApiProperty({ type: [SkippedRuleDto], description: 'Rules of Table 4-2 that do not apply to these choices, and why' })
  skipped: SkippedRuleDto[];

  @ApiProperty({ description: 'An overcast spell: the choices need a preparation round' })
  needsPreparation: boolean;

  @ApiProperty({ description: 'Action points the cast takes', example: 4 })
  actionPoints: number;

  static fromPreview(preview: SpellPreview): SpellPreviewDto {
    const dto = new SpellPreviewDto();
    dto.modifiers = preview.modifiers.map(modifier => KeyValueModifierDto.fromEntity(modifier));
    dto.bonus = preview.bonus;
    dto.skipped = preview.skipped.map(rule => SkippedRuleDto.fromEntity(rule));
    dto.needsPreparation = preview.needsPreparation;
    dto.actionPoints = preview.actionPoints;
    return dto;
  }
}

/** The spell of a `cast_spell` action, as the domain keeps it (spec 030). */
@ApiSchema({ description: 'Detail of a spell action.' })
export class ActionSpellDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description:
      'The spell cast, from the caster spellbook. `adjusted` {range, area, duration, sources[{traitId, tier, ' +
      'applies}]} holds them with the magical talents of the caster, when any changes them',
  })
  spell: ActionSpell['spell'];

  @ApiProperty({ type: 'object', additionalProperties: true, description: 'Realms, realm stat bonus, level and list ranks' })
  caster: ActionSpell['caster'];

  @ApiPropertyOptional({ description: 'Options chosen', type: 'object', additionalProperties: true })
  options?: ActionSpell['options'];

  @ApiPropertyOptional({ type: 'object', additionalProperties: true, description: 'SCR: roll, modifiers and total' })
  roll?: ActionSpell['roll'];

  @ApiProperty({ description: 'Result of the casting roll', type: String, enum: ['success', 'no-effect', 'failure'], required: false })
  result?: ActionSpell['result'];

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'Spell failure roll; talentModifier (Inglorious Failure +5, Graceful Recovery -5 per tier), total from 1',
  })
  failure?: ActionSpell['failure'];

  @ApiProperty({ description: 'Targets of the spell and their resistance', type: 'array', items: { type: 'object' }, required: false })
  targets?: ActionSpell['targets'];

  @ApiProperty({ description: 'Power points spent', type: Number, nullable: true, required: false })
  powerPointsSpent?: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    required: false,
    description: 'Power points Power Recycling saved from a failed cast in the proposal (null without it)',
  })
  powerPointsRecycled?: number | null;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    description:
      'Attack of an attack spell (bolt or ball), resolved with the attack endpoints after a successful SCR. ' +
      'maxTargets of a bolt with Scope Skills (1 when missing)',
  })
  attack?: ActionSpell['attack'];

  static fromEntity(entity: ActionSpell): ActionSpellDto {
    return Object.assign(new ActionSpellDto(), structuredClone(entity));
  }
}
