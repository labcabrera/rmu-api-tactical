/**
 * Starts OpenTelemetry before the application loads. Node runs this file first: `node --import ./dist/telemetry.js`.
 *
 * Telemetry is off unless OTEL_EXPORTER_OTLP_ENDPOINT is set: nothing is loaded and the service runs as without this
 * file. Everything else is read by the SDK from the standard OTEL_* variables (service name, sampler, exporters).
 */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { telemetryEnabled } from './bootstrap/telemetry-env.js';

function packageVersion(): string | undefined {
  try {
    return (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version?: string }).version;
  } catch {
    return undefined;
  }
}

if (telemetryEnabled()) {
  // The application, Express and Mongoose are native ESM: this hook lets the instrumentations patch them.
  // The message channel limits it to the modules an instrumentation asks for; wrapping every module of the
  // application costs about 100 MB of memory at startup.
  const { createAddHookMessageChannel } = await import('import-in-the-middle');
  const { registerOptions, waitForAllMessagesAcknowledged } = createAddHookMessageChannel();
  register('import-in-the-middle/hook.mjs', import.meta.url, registerOptions);

  const { startNodeSdk } = await import('@opentelemetry/sdk-node');
  const { HttpInstrumentation } = await import('@opentelemetry/instrumentation-http');
  const { UndiciInstrumentation } = await import('@opentelemetry/instrumentation-undici');
  const { ExpressInstrumentation } = await import('@opentelemetry/instrumentation-express');
  const { MongoDBInstrumentation } = await import('@opentelemetry/instrumentation-mongodb');
  const { MongooseInstrumentation } = await import('@opentelemetry/instrumentation-mongoose');
  const { KafkaJsInstrumentation } = await import('@opentelemetry/instrumentation-kafkajs');
  const { RuntimeNodeInstrumentation } = await import('@opentelemetry/instrumentation-runtime-node');

  process.env.OTEL_SERVICE_NAME ??= 'rmu-api-tactical';
  // http/protobuf is what the collectors of the platform and Grafana Cloud take on the same port.
  process.env.OTEL_EXPORTER_OTLP_PROTOCOL ??= 'http/protobuf';
  const version = packageVersion();

  const sdk = startNodeSdk({
    resourceAttributes: version ? { 'service.version': version } : {},
    // Only what this service uses, not the package with every instrumentation. The one of NestJS does not support
    // Nest 12 yet: the Express spans already name the route.
    instrumentations: [
      // The health check is called every few seconds by the container runtime, and a stream of notices stays
      // open for as long as its browser tab: neither is a request worth a trace.
      new HttpInstrumentation({
        ignoreIncomingRequestHook: request => {
          const path = request.url?.split('?')[0] ?? '';
          return path.startsWith('/v1/health') || path.endsWith('/events');
        },
      }),
      new UndiciInstrumentation(),
      new ExpressInstrumentation(),
      new MongoDBInstrumentation(),
      new MongooseInstrumentation(),
      new KafkaJsInstrumentation(),
      new RuntimeNodeInstrumentation(),
    ],
  });

  await waitForAllMessagesAcknowledged();

  // Sends what is still queued before the process ends.
  let closing: Promise<void> | undefined;
  const shutdown = () => (closing ??= sdk.shutdown().catch(() => undefined));
  process.once('beforeExit', () => void shutdown());
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => void shutdown());
  }
}
