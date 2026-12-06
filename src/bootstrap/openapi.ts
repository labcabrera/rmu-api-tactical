import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import type { Request, Response } from 'express';

/** What the API is for and how it behaves, as the first thing a reader of the contract sees (Markdown). */
const DESCRIPTION = `
The Tactical API runs the combats of RMU Engine: the tactical games, their rounds and phases, and the actions the
actors declare and resolve in them. RMU Engine is an online assistant for the Rolemaster Unified role-playing game: a
fan project, not affiliated with Iron Crown Enterprises.

## What it offers

- **Games**: the combats of a campaign, with the factions and actors that take part and the sides they fight on,
  their rounds and phases, and the outcome that goes back to the characters when the combat ends.
- **Actor rounds**: the state of each actor in a round: initiative, hits, fatigue, effects, injuries and their
  treatment, poisons, alerts to resolve and what it carries.
- **Actions**: what an actor does in a round (attacks, movement, maneuvers, spells, medical care, using an item),
  from its declaration to its resolution, with the action points it spends in each phase.
- **Fear and morale**: the group checks of a side, and the resistance rolls of an actor.
- **Live updates**: a stream of notices that tells the clients of a game that something changed.

The characters, NPCs, items, spells and attack tables belong to other RMU APIs, which this one reads.

## Access

Every operation needs an access token of the RMU realm of Keycloak. A tactical game follows its campaign: the game
masters change everything in it, the players read it and act with the actors that are theirs. Administrators
(\`rmu-admin\`) reach everything.

## Conventions

- **Search**: collections take \`q\`, an RSQL expression (\`==\`, \`!=\`, \`<\`, \`<=\`, \`>\`, \`>=\`, \`=in=\`, \`=out=\`,
  \`=re=\` for a case-insensitive contains; \`;\` is and, \`,\` is or).
- **Paging**: \`page\` and \`size\`, up to 100 items.
- **Errors**: \`{ statusCode, error, code, message, timestamp, path }\`. \`code\` is stable and meant for clients.
- **Concurrent changes**: stored entities carry a \`version\`. A \`PATCH\` may send the one it read, and gets 409
  \`version-conflict\` when the entity has changed since.
- **Request limit**: requests are limited per client address, and answer 429 with \`Retry-After\` beyond the limit.
- **Who wrote**: a client may send \`X-RMU-Client\`, an identifier of its own, which the notices of the stream carry
  back so it can ignore the changes it made itself.
`.trim();

/** The tags of the operations, each with the resource it groups. */
const TAGS: Record<string, string> = {
  Games: 'Tactical games: their factions, actors and sides, rounds and phases, and their outcome.',
  'Fear, morale and resistance': 'Fear, morale and rally checks of the groups of a game, and resistance rolls of an actor.',
  'Actor rounds': 'State of an actor in a round: initiative, hits, fatigue, effects and alerts.',
  'Actor health': 'Injuries of an actor in a round and their treatment, and poisons.',
  Actions: 'Declaration and progress of the actions of a round.',
  Attacks: 'Resolution of an attack: preparation, parries, rolls and damage.',
  'Movement and maneuvers': 'Resolution of movements and maneuvers.',
  Spells: 'Resolution of a spell: casting roll, failure, resistance and power points.',
  'Medical care and items': 'Resolution of medical care and of the use of an item.',
  Stats: 'Counts for the administration.',
};

/** Identifier of the contract: the name of its file under docs/apis/provided. */
export const OPENAPI_ID = 'rmu-api-tactical-v1';

/**
 * The OpenAPI document of the API, from its controllers and DTOs. The Swagger UI serves it and `pnpm openapi:export`
 * writes it to docs/apis/provided, so both come from here. It takes the Keycloak address as an argument because the
 * export reads the modules without starting them, and has no ConfigService.
 */
export function buildOpenApiDocument(app: INestApplication, iam: { uri: string; realm: string }): OpenAPIObject {
  const oidcUri = `${iam.uri}/realms/${iam.realm}/protocol/openid-connect`;
  const openApiConfig = new DocumentBuilder()
    .setTitle('RMU Tactical API')
    .setDescription(DESCRIPTION)
    .setOpenAPIVersion('3.1.0')
    // Version of the contract, not of the service: it changes when the published contract does.
    .setVersion('1.0.0')
    .setLicense('GPL-3.0', 'https://www.gnu.org/licenses/gpl-3.0.html')
    .addExtension('x-api-id', OPENAPI_ID, 'info')
    .addExtension('x-audience', 'internal', 'info')
    .addExtension('x-owner-team', 'rmu-engine', 'info')
    .addExtension('x-lifecycle', 'beta', 'info')
    .setExternalDoc('Project documentation', 'https://github.com/labcabrera/rmu-api-tactical/tree/master/docs')
    .addOAuth2(
      {
        type: 'oauth2',
        flows: {
          authorizationCode: {
            authorizationUrl: `${oidcUri}/auth`,
            tokenUrl: `${oidcUri}/token`,
            scopes: {
              read: 'Read',
              write: 'Write',
            },
          },
        },
      },
      'oauth2',
    )
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
      'access-token',
    )
    .build();
  // Every tag the controllers use, with what its resource is.
  openApiConfig.tags = Object.entries(TAGS).map(([name, description]) => ({ name, description }));
  // The tags are the ones each operation declares, not the name of its controller.
  const document = SwaggerModule.createDocument(app, openApiConfig, { autoTagControllers: false });
  // DocumentBuilder.setContact() always writes an email: the contact has none.
  document.info.contact = { name: 'RMU Engine (Luis Cabrera)', url: 'https://github.com/labcabrera/rmu-api-tactical/issues' };
  // Every operation needs a token. The health check, which is public, is not part of the contract.
  for (const methods of Object.values(document.paths)) {
    for (const operation of Object.values(methods as Record<string, unknown>)) {
      if (operation && typeof operation === 'object' && 'responses' in operation) {
        (operation as { security?: Record<string, string[]>[] }).security = [{ oauth2: [], 'access-token': [] }];
      }
    }
  }
  moveParameterExamples(document);
  return document;
}

/**
 * The examples of a query DTO belong to the schema of its parameter, as a list (OpenAPI 3.1, where `example` is
 * deprecated in a schema). @nestjs/swagger writes that list on the parameter itself, where only a map is valid, and
 * the `example` of @ApiQuery inside the schema.
 */
function moveParameterExamples(document: OpenAPIObject) {
  type Parameter = { examples?: unknown; schema?: { example?: unknown; examples?: unknown[] } };
  for (const methods of Object.values(document.paths)) {
    for (const operation of Object.values(methods as Record<string, { parameters?: Parameter[] }>)) {
      for (const parameter of operation?.parameters ?? []) {
        if (!parameter.schema) continue;
        if (Array.isArray(parameter.examples)) {
          parameter.schema.examples = parameter.examples;
          delete parameter.examples;
        }
        if (parameter.schema.example !== undefined) {
          parameter.schema.examples = [parameter.schema.example];
          delete parameter.schema.example;
        }
      }
    }
  }
}

export function configureOpenApi(app: INestApplication) {
  const config = app.get(ConfigService);
  const document = buildOpenApiDocument(app, {
    uri: config.get<string>('RMU_IAM_URI')!,
    realm: config.get<string>('RMU_IAM_REALM')!,
  });
  SwaggerModule.setup('api-docs', app, document, {
    swaggerOptions: {
      urls: [
        {
          url: '/api-spec',
          name: 'OpenAPI Specification',
        },
      ],
    },
  });
  app.use('/api-spec', (_req: Request, res: Response) => {
    res.json(document);
  });
}
