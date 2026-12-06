import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { ActionManeuver } from '../../../domain/value-objects/action-maneuver.vo.js';
import { ActionManeuverModifiersDto } from './action-maneuver-modifiers.dto.js';
import { ActionManeuverResultDto } from './action-maneuver-result.dto.js';
import { ActionRollDto } from './action-roll.dto.js';

@ApiSchema({ description: 'Detail of a maneuver action.' })
export class ActionManeuverDto {
  modifiers: ActionManeuverModifiersDto;
  roll?: ActionRollDto;
  result?: ActionManeuverResultDto;

  @ApiProperty({ description: 'Percent maneuvers: percent accumulated with the actions it continues', required: false })
  progress?: number;

  @ApiProperty({ description: 'Percent maneuver this one continues', required: false })
  continuesActionId?: string;

  static fromEntity(entity: ActionManeuver): ActionManeuverDto {
    const dto = new ActionManeuverDto();
    dto.modifiers = ActionManeuverModifiersDto.fromEntity(entity.modifiers);
    dto.roll = entity.roll ? ActionRollDto.fromEntity(entity.roll) : undefined;
    dto.result = entity.result ? ActionManeuverResultDto.fromEntity(entity.result) : undefined;
    dto.progress = entity.progress ?? undefined;
    dto.continuesActionId = entity.continuesActionId ?? undefined;
    return dto;
  }
}
