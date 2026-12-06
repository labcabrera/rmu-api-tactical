# Messaging

This document describes the Kafka topics rmu-api-tactical produces and consumes. It is intended for developers of the service and of the services that exchange events with it.

## Overview

The service publishes an event whenever a game, an actor round or an action changes, and reads the events of the games and factions of rmu-api-strategic to keep its copies of members and players in step and to delete the combats of a deleted campaign. There is no AsyncAPI contract for these topics yet.

Every event is JSON with the same envelope: `eventType`, `eventVersion`, `eventTime`, `producer` (the value of `RMU_KAFKA_CLIENT_ID`) and `data` with the state of the entity.

These events are apart from the live notices the browsers receive, which are a server-sent stream of the REST API and do not go through Kafka.

## Produced topics

Topic names are `internal.rmu-tactical.<aggregate>.<event>.v1`.

| Topic | Key | Schema | Contract |
| --- | --- | --- | --- |
| `internal.rmu-tactical.game.{created,updated,deleted}.v1` | None | JSON, the game | None |
| `internal.rmu-tactical.game.{round-started,phase-started,finished,applied}.v1` | None | JSON, the game | None |
| `internal.rmu-tactical.actor-round.*.v1` | None | JSON, the actor round | None |
| `internal.rmu-tactical.action.*.v1` | None | JSON, the action | None |

rmu-api-tactical-board consumes `game.deleted` to delete the board of a deleted game.

## Consumed topics

The consumer group is the value of `RMU_KAFKA_CONSUMER_GROUP_ID`, `rmu-api-tactical-consumer` in the example files.

| Topic | Consumer group | Schema | Purpose |
| --- | --- | --- | --- |
| `internal.rmu-strategic.game.deleted.v1` | `rmu-api-tactical-consumer` | JSON | Deletes the tactical games of a deleted campaign. |
| `internal.rmu-strategic.game.{created,updated}.v1` | `rmu-api-tactical-consumer` | JSON | Keeps the owner and the members of the campaign in its tactical games. |
| `internal.rmu-strategic.faction.{created,updated}.v1` | `rmu-api-tactical-consumer` | JSON | Keeps the players of a faction in the tactical games of its campaign. |
| `internal.rmu-strategic.faction.deleted.v1` | `rmu-api-tactical-consumer` | JSON | Removes a deleted faction from those copies. |

## Delivery and ordering

Messages have no key. The producer chooses the partition itself, from a hash of the entity id over `RMU_KAFKA_DEFAULT_PARTITIONS`, so the events of one entity keep their order.

Events are published after the change is saved, outside any transaction. A publication that fails is logged and the request succeeds, so a consumer can miss an event.

## Error handling

The service defines no dead letter topics and no retry topics. A consumer that fails logs the error with the id of the entity and does not throw it again, so a permanent error cannot block the partition. The commands the consumers run can be repeated, so a missed one is run again by hand.
