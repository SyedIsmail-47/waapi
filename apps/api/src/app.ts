import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import sensible from "@fastify/sensible";
import { createDb } from "@waapi/db";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { config } from "./config.js";
import { defaultPinoRedact } from "./lib/log-redact.js";
import authPlugin from "./plugins/auth.js";
import errorHandler from "./plugins/error-handler.js";
import rateLimit from "./plugins/rate-limit.js";
import requestId from "./plugins/request-id.js";
import authRoutes from "./routes/v1/auth.js";
import billingRoutes from "./routes/v1/billing.js";
import healthRoutes from "./routes/v1/health.js";
import messageRoutes from "./routes/v1/messages.js";
import sendRoutes from "./routes/v1/send.js";
import sessionRoutes from "./routes/v1/sessions.js";
import webhookRoutes from "./routes/v1/webhooks.js";
import { closeQueues } from "./services/queues.js";
import { purgeAuthArtifacts } from "./services/auth.js";
import { purgeRetentionTables } from "./services/retention.js";
import { finalizeDeletedSessions } from "./services/sessions.js";
import { sweepStaleOutbound, sweepStaleSending } from "./services/send.js";
import "./types.js";

export type BuiltApp = FastifyInstance & {
  registeredRoutes: Array<{ method: string; url: string }>;
};

export type BuildAppOptions = {
  /** Override Fastify logger (tests capture streams / custom redact). */
  logger?: FastifyServerOptions["logger"];
};

function corsOriginConfig(): boolean | string[] | ((origin: string | undefined, cb: (err: Error | null, allow: boolean) => void) => void) {
  // Default: no browser CORS (API clients / same-origin gateway).
  // Set CORS_ORIGINS to a comma-separated allowlist when a dashboard origin needs access.
  const raw = config.CORS_ORIGINS?.trim();
  if (!raw) return false;
  const list = raw.split(",").map((s) => s.trim()).filter(Boolean);
  if (list.includes("*")) {
    return (origin, cb) => cb(null, Boolean(origin));
  }
  return list;
}

function defaultLogger(): FastifyServerOptions["logger"] {
  const base = {
    level: config.LOG_LEVEL,
    redact: defaultPinoRedact,
  };
  if (config.NODE_ENV === "development") {
    return { ...base, transport: { target: "pino-pretty" } };
  }
  return base;
}

export async function buildApp(opts: BuildAppOptions = {}): Promise<BuiltApp> {
  const app = Fastify({
    // Numeric hop count (default 1). Boolean `true` would trust the entire chain.
    trustProxy: config.TRUST_PROXY_HOPS as unknown as boolean,
    logger: opts.logger ?? defaultLogger(),
    genReqId: (request) => {
      const supplied = request.headers["x-request-id"];
      return typeof supplied === "string" && supplied.length <= 128
        ? supplied
        : crypto.randomUUID();
    },
  }) as unknown as BuiltApp;

  const registeredRoutes: Array<{ method: string; url: string }> = [];
  app.decorate("registeredRoutes", registeredRoutes);
  app.addHook("onRoute", (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    for (const method of methods) {
      if (method === "HEAD" || method === "OPTIONS") continue;
      registeredRoutes.push({ method, url: route.url });
    }
  });

  const database = createDb(config.DATABASE_URL);
  app.decorate("database", database);
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(helmet, {
    global: true,
    contentSecurityPolicy: config.ENABLE_DOCS
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", "data:"],
            frameAncestors: ["'none'"],
          },
        }
      : {
          directives: {
            defaultSrc: ["'none'"],
            frameAncestors: ["'none'"],
          },
        },
  });
  await app.register(cors, {
    origin: corsOriginConfig() as boolean | string[],
  });
  await app.register(sensible);
  await app.register(cookie);

  if (config.ENABLE_DOCS) {
    const [{ default: swagger }, { jsonSchemaTransform }, swaggerUi] = await Promise.all([
      import("@fastify/swagger"),
      import("fastify-type-provider-zod"),
      import("@fastify/swagger-ui"),
    ]);
    await app.register(swagger, {
      openapi: { info: { title: `${config.BRAND_NAME} API`, version: "1.0.0" } },
      transform: jsonSchemaTransform,
    });
    await app.register(swaggerUi.default, { routePrefix: "/docs" });
    app.get("/openapi.json", async () => app.swagger());
  }

  await app.register(requestId);
  await app.register(errorHandler);
  await app.register(rateLimit);
  await app.register(authPlugin);
  await app.register(healthRoutes);
  await app.register(authRoutes, { prefix: "/api/v1/auth" });
  await app.register(billingRoutes, { prefix: "/api/v1" });
  await app.register(sessionRoutes, { prefix: "/api/v1/sessions" });
  await app.register(sendRoutes, { prefix: "/api/v1" });
  await app.register(messageRoutes, { prefix: "/api/v1/messages" });
  await app.register(webhookRoutes, { prefix: "/api/v1/sessions" });

  const purgeTimer = setInterval(() => {
    void purgeAuthArtifacts(database).catch(() => undefined);
    void purgeRetentionTables(database).catch(() => undefined);
    void finalizeDeletedSessions(database).catch(() => undefined);
    void sweepStaleOutbound(database).catch(() => undefined);
    void sweepStaleSending(database).catch(() => undefined);
    void import("./services/billing/index.js").then(({ sweepBillingExpirations }) =>
      sweepBillingExpirations(database),
    ).catch(() => undefined);
  }, 60 * 60_000);
  purgeTimer.unref?.();

  // Faster sweep for stuck outbound / soft-deleted sessions in process.
  const sweepTimer = setInterval(() => {
    void sweepStaleOutbound(database).catch(() => undefined);
    void sweepStaleSending(database).catch(() => undefined);
    void finalizeDeletedSessions(database).catch(() => undefined);
  }, 30_000);
  sweepTimer.unref?.();

  // Billing trial/grace expiry (every 5 min).
  const billingSweepTimer = setInterval(() => {
    void import("./services/billing/index.js").then(({ sweepBillingExpirations }) =>
      sweepBillingExpirations(database),
    ).catch(() => undefined);
  }, 5 * 60_000);
  billingSweepTimer.unref?.();

  app.addHook("onClose", async () => {
    clearInterval(purgeTimer);
    clearInterval(sweepTimer);
    clearInterval(billingSweepTimer);
    await closeQueues();
    await database.client.end();
  });
  return app;
}

export async function buildInternalApp(
  database: ReturnType<typeof createDb>,
): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: config.LOG_LEVEL, redact: defaultPinoRedact },
    trustProxy: false,
  });
  app.decorate("database", database);
  const adminRoutes = await import("./routes/internal/admin.js");
  await app.register(adminRoutes.default, { prefix: "/internal/admin" });
  return app;
}
