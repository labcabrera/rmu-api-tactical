# Integrations

This document describes the external APIs rmu-api-tactical consumes. It is intended for developers of the service and of the APIs it calls.

## Overview

The service owns the combats but not the characters that fight them or the tables they are resolved with, so it reads them from the other RMU APIs with synchronous REST calls. Inside a request a call carries the access token of the caller, so the other API applies its own permissions; outside one (a Kafka consumer) it carries the service token obtained from Keycloak with client credentials. Every call has a timeout of `RMU_HTTP_TIMEOUT_MS`: an API that does not answer in time is a `504` `upstream-timeout`, and one that fails a `502`. Nothing is cached between requests.

Each client is an adapter under `src/modules/<feature>/infrastructure/api-clients/`, behind a port of its module. They share `shared/infrastructure/http/http-client.ts` and `shared/infrastructure/security/token.service.ts`.

## Consumed APIs

| API | Purpose | Owner | Contract |
| --- | --- | --- | --- |
| rmu-api-strategic | The campaign of a game, its factions, characters, their spells and items; and the outcome of a finished game, which it applies to the characters. | RMU Engine | `docs/apis/provided/rmu-api-strategic-v1.yaml` of rmu-api-strategic. |
| rmu-api-core | Realms, skills, maneuvers, fighting styles, and the healing, poison and fear tables. | RMU Engine | `docs/apis/provided/rmu-api-core-v1.yaml` of rmu-api-core. |
| rmu-api-attack-tables | Attack, critical and fumble tables, the location of a critical and the spellcasting tables. | RMU Engine | Served by rmu-api-attack-tables at `/api-spec`. |
| rmu-api-npcs | The NPCs that take part in a game. | RMU Engine | Served by rmu-api-npcs at `/api-spec`. |

None of these contracts is copied to `docs/apis/consumed/`.

## Consumers of this API

The RMU Engine frontends, and rmu-api-tactical-board, which reads a game and what the caller may do in it with the token of the caller.
