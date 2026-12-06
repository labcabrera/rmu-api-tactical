# Architecture

This document describes how rmu-api-tactical is built: its architectural style, components, technology and dependencies. It is intended for developers and architects working on or reviewing the service.

## Overview

rmu-api-tactical runs the combats of RMU Engine. A tactical game is a combat of a campaign: the factions and actors that take part, the sides they fight on, and its rounds and phases. Each actor has a state per round (initiative, action points, hits, fatigue, effects, injuries) and declares actions that are resolved step by step: attacks, movements, maneuvers, spells, medical care. The service applies the rules and reads the tables it needs from other RMU APIs. When a game finishes, its outcome goes back to the characters of the campaign, which rmu-api-strategic keeps.

## Architectural style

The service follows hexagonal architecture with CQRS, on the template of rmu-api-core. Each feature is a module under `src/modules/<feature>/` with four layers:

- `domain`: aggregates, value objects, domain services and events. It imports nothing from the other layers.
- `application`: commands, queries and their handlers under `cqrs/`, and the ports the handlers depend on under `ports/`.
- `infrastructure`: adapters of the ports, such as Mongo repositories and the clients of other APIs.
- `interfaces`: REST controllers with their DTOs under `http/`, and Kafka consumers under `messaging/`.

Dependencies point inwards. Ports are interfaces with a `Symbol` token exported next to them, and each module binds the token to its adapter.

`src/modules/shared/` holds what every module uses: the base aggregate and repository, the domain event publisher, RSQL search, the JWT strategy and guards, the tokens for the calls to other APIs, the HTTP client, the error filter and the live notices.

## Context

![C4 context](../diagrams/c4-context.svg)

Source: [c4-context.puml](../diagrams/c4-context.puml). Players and game masters use the RMU Engine frontends, which call this API through the gateway and listen to its stream of notices. rmu-api-tactical-board reads the games and what the caller may do in them. The service reads characters, factions and items from rmu-api-strategic and sends it the outcome of a game, reads catalogs and tables from the other RMU APIs, stores its data in MongoDB, validates tokens issued by Keycloak and exchanges events through Kafka.

## Components

![C4 components](../diagrams/c4-component.svg)

Source: [c4-component.puml](../diagrams/c4-component.puml).

| Component | Responsibility |
| --- | --- |
| REST controllers | Expose the operations of the [OpenAPI contract](../apis/provided/rmu-api-tactical-v1.yaml), validate requests and map results to response DTOs. |
| Authentication and game access | Validate access tokens and check what the caller may do in a game, an actor round or an action. |
| Command and query handlers | Run the use cases of each module. |
| Domain model | Games, actor rounds and actions, with the rules of combat that change them. |
| Repository adapters | Load and save aggregates in MongoDB with a version check. |
| Domain event publisher | Publishes the events of the aggregates to Kafka. |
| Event consumers | Follow the games and factions of rmu-api-strategic: members, players and deletions. |
| API clients | Read characters, catalogs and tables of other RMU APIs, and send the outcome of a game. |
| Live notices | Tell the clients of a game, over a server-sent stream, that something changed. |

The modules are `games`, `actor-rounds`, `actions`, `psychology`, `poisons`, `npcs`, `strategic` and `stats`.

## Live notices

`GET /v1/tactical-games/{id}/events` is a server-sent stream for whoever reads the game. It carries only notices: a client reads the game, its actions and its actor rounds again through their operations. One interceptor (`shared/interfaces/http/game-notice.interceptor.ts`) runs after every write that ends well, and `game-notice.ts` names the notice by route, so a new operation is announced without any change unless it deserves an event of its own.

A notice carries `client`, the `X-RMU-Client` header of the write, so a browser tab tells its own changes apart. The stream sends `ready` when it opens and `ping` every 25 seconds, and ends when the game is deleted and when the token it was opened with expires.

The streams live in the memory of the process (`InMemoryGameNotifier`, behind the `GameNotifier` port). This is enough for one replica: with more, a client would only hear the writes that reach its own replica.

## Technology stack

| Technology | Version | Purpose |
| --- | --- | --- |
| Node.js | 24 | Runtime. |
| TypeScript | 6 | Language, as ES modules. |
| NestJS | 12 | Application framework, with its CQRS, microservices, Swagger, Terminus and throttler modules. |
| Mongoose | 9 | MongoDB object modelling. |
| kafkajs | 2 | Kafka producer and consumer. |
| Passport JWT and jwks-rsa | 4 | Access token validation. |
| Joi | 18 | Validation of the environment at start-up. |
| SWC | 1 | Build, without type checking. |
| Vitest | 5 | Unit and end-to-end tests. |
| pnpm | 10 | Package manager. |

## External dependencies

| Dependency | Type | Purpose | Reference |
| --- | --- | --- | --- |
| MongoDB | Database | Stores games, actor rounds and actions. | [Persistence](persistence.md) |
| Kafka | Broker | Publishes the events of the aggregates and receives the events of rmu-api-strategic. | [Messaging](messaging.md) |
| Keycloak | Identity provider | Issues the access tokens the service validates and its own service token. | [Security](security.md) |
| rmu-api-strategic, rmu-api-core, rmu-api-attack-tables, rmu-api-npcs | REST APIs | Characters, catalogs, tables and NPCs. | [Integrations](integrations.md) |

## Related decisions

The order in which a round is resolved is decided in ADR 0013 of rmu-platform. The project has no architectural decision records of its own under `docs/adr/` yet.
