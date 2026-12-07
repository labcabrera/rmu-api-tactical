# Security

This document describes how rmu-api-tactical authenticates and authorizes requests and protects secrets and sensitive data. It is intended for developers and security reviewers.

## Overview

The service exposes a REST API to the RMU Engine frontends and to rmu-api-tactical-board, consumes Kafka events and calls four other RMU APIs. Every REST operation needs a valid access token except `GET /v1/health`, an operational endpoint outside the contract. Requests pass through `helmet`, a request limit per client IP and, when `RMU_CORS_ORIGINS` is set, CORS for those origins only. Bodies are limited to 100 KB.

## Inbound authentication

REST requests carry an OAuth 2.0 bearer access token issued by the Keycloak realm of RMU. The service validates its RS256 signature against the JWKS of `RMU_IAM_JWK_URI`, its issuer (`RMU_IAM_ISSUER_URI`), its audience (`RMU_IAM_AUDIENCE`) and its expiry. The keys are cached. The stream of notices is opened with the same token and ends when it expires.

Kafka events are not authenticated by the service: access to the broker is restricted by the network it runs in.

## Authorization

Permissions come from the `groups` claim of the token and from the game an entity belongs to:

| Who | What it allows |
| --- | --- |
| `rmu-user` | Create games in the campaigns it masters, and take part in the games it reads. |
| `rmu-admin` | Everything. |
| Service account of another RMU API | Everything, as an administrator. |

A tactical game follows its campaign:

- It is managed (changed, played, finished, deleted, its factions and actors) by its owner, the game masters of its campaign and the administrators.
- It is read as its campaign says: a public one by everybody, a private one by its managers and the members of the campaign. Listings of games, actor rounds and actions only return what the caller reads.
- A player acts for the actors that are theirs: declares and resolves their actions and changes their actor rounds. A defender declares a parry on the action of the attacker as long as one of the actors of the game is theirs.

The checks run at the HTTP edge (`GameAccessGuard`, `ActorRoundAccessGuard` and `ActionAccessGuard`, over the `GameGuardPort`), not in the command handlers: a handler runs commands of its own on actors the caller does not own, as when an attack damages its target. The game stores what the checks need from its campaign, so they make no call to rmu-api-strategic.

The contract declares the scopes `read` and `write`, but the service does not check scopes.

## Outbound credentials

Inside a request, calls to the other RMU APIs carry the access token of the caller. Outside one they use a service token obtained from Keycloak with the client credentials flow (`RMU_IAM_TOKEN_URI`, `RMU_IAM_CLIENT_ID`, `RMU_IAM_CLIENT_SECRET`), cached until it expires. The connections to MongoDB and Kafka use what their connection settings carry.

## Secrets management

| Secret | Store | Injection |
| --- | --- | --- |
| `RMU_IAM_CLIENT_SECRET` | Environment of the deployment | Environment variable at start-up |
| `RMU_MONGO_TACTICAL_URI` | Environment of the deployment | Environment variable at start-up |

No rotation procedure is defined.

## Sensitive data

The service stores the Keycloak id of the owner of each entity and, in a game, the ids of the members of its campaign and of the players of its factions. A notice of the stream carries the id and the display name of who made the change. It stores no email addresses, passwords or payment data. Error responses carry a stable code and a message, never a stack trace.

## API security profile

Frontend-to-backend for the RMU Engine frontends, which sign in with Authorization Code and PKCE, and backend-to-backend for the calls between RMU APIs. No exceptions are recorded.
