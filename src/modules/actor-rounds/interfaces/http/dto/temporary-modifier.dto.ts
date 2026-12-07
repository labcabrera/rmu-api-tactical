import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import {
  type ItemConsumed,
  TEMPORARY_MODIFIER_KINDS,
  TEMPORARY_MODIFIER_SOURCES,
  type TemporaryModifier,
  type TemporaryModifierKind,
  type TemporaryModifierSource,
} from '../../../domain/value-objects/temporary-modifier.vo.js';

/** A lasting morale or fear RR modifier (workspace spec 068, decision 19). */
@ApiSchema({ description: 'A modifier an actor has for a time.' })
export class TemporaryModifierDto {
  @ApiProperty({ description: 'Identifier' })
  id: string;

  @ApiProperty({ description: 'What it modifies', type: String, enum: TEMPORARY_MODIFIER_KINDS })
  kind: TemporaryModifierKind;

  @ApiProperty({ description: 'Value of the modifier', example: 5 })
  value: number;

  @ApiProperty({ description: 'What gave the modifier', type: String, enum: TEMPORARY_MODIFIER_SOURCES })
  source: TemporaryModifierSource;

  @ApiProperty({ type: Number, nullable: true, description: 'Days of campaign it lasts; null until the game master removes it' })
  days: number | null;

  @ApiProperty({ description: 'When it was created' })
  createdAt: string;

  @ApiProperty({ type: String, nullable: true, description: 'Game that created it; null when it came from the character' })
  tacticalGameId: string | null;

  static fromEntity(entity: TemporaryModifier): TemporaryModifierDto {
    return Object.assign(new TemporaryModifierDto(), entity);
  }
}

/** Units of a strategic item spent in the game (workspace spec 068, decision 7). */
@ApiSchema({ description: 'Units of an item spent in a game.' })
export class ItemConsumedDto {
  @ApiProperty({ description: 'Identifier of the item' })
  itemId: string;

  @ApiProperty({ description: 'Units spent', example: 1 })
  amount: number;

  static fromEntity(entity: ItemConsumed): ItemConsumedDto {
    return Object.assign(new ItemConsumedDto(), entity);
  }
}
