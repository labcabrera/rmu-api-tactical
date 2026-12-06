# Persistence

This document describes how rmu-api-tactical stores its data. It is intended for developers and for whoever administers the database.

## Database

MongoDB, reached through Mongoose with the connection string of `RMU_MONGO_TACTICAL_URI`. Locally it is the `rmu-mongo` container started from rmu-platform. The end-to-end tests use an in-memory server.

## Schema ownership

The service owns the `rmu-tactical` database. No other application reads or writes it: the other RMU APIs get this data through the REST API and its events.

## Data model

Stored aggregates carry `id`, `owner`, `version`, `createdAt` and `updatedAt`. Actor rounds and actions carry the `gameId` of their game, which decides who reads and changes them.

| Collection | Content |
| --- | --- |
| `tactical-games` | Games, with their factions, actors, sides, environment, round and phase, and their outcome once finished. |
| `actor-rounds` | State of each actor in each round: initiative, action points, hits, fatigue, effects, injuries, alerts and items. |
| `actions` | Actions declared in a round, with the action points spent and the detail of their resolution. |

A game copies from its campaign what the access checks need (its owner, its members, whether it is public and the players of each faction), so reading or changing a game makes no call to rmu-api-strategic. The copies follow the events of that service.

Writes use optimistic concurrency: an update is applied only while the stored `version` is still the one that was loaded, and each write adds one to it.

## Migrations

The service runs no migrations at start-up. Mongoose creates the collections and indexes it declares. Changes to stored documents are scripts applied with `make mongo-migrate` of rmu-platform, which records the ones already run. Most are kept in rmu-platform; `scripts/migrations/` of this repository holds an early one.

## Data retention

Data is kept until a game master or an administrator deletes the game. Deleting a game deletes its actor rounds and actions, and deleting a campaign in rmu-api-strategic deletes its tactical games. There is no scheduled purge.
