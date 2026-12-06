import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import type { BodySide } from '../../../domain/value-objects/injury.vo.js';
import {
  LOST_LIMB_LOCATIONS,
  type LostLimb,
  type LostLimbCause,
  type LostLimbLocation,
} from '../../../domain/value-objects/lost-limb.vo.js';

/** Workspace spec 079, C1: a limb the actor lost for good. */
@ApiSchema({ description: 'A limb an actor lost.' })
export class LostLimbDto {
  @ApiProperty({ description: 'Part of the body', type: String, enum: LOST_LIMB_LOCATIONS })
  location: LostLimbLocation;

  @ApiProperty({ description: 'Side of the body: left or right', type: String, enum: ['left', 'right'] })
  side: BodySide;

  @ApiProperty({ description: 'When it was lost' })
  at: string;

  @ApiProperty({ description: 'What caused it', type: String, enum: ['amputation', 'limb-loss'], required: false })
  cause?: LostLimbCause;

  @ApiProperty({ description: 'Identifier of the game where it happened', required: false })
  tacticalGameId?: string;

  @ApiProperty({ required: false, description: 'The injury that cost the limb' })
  injuryId?: string;

  @ApiProperty({ required: false, description: 'Day of the campaign, when strategic knows it' })
  gameDay?: number;

  static fromEntity(entity: LostLimb): LostLimbDto {
    return Object.assign(new LostLimbDto(), entity);
  }
}
