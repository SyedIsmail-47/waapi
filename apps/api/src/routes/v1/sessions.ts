import type { FastifyPluginAsync } from "fastify";
import { createSessionBodySchema, updateSessionBodySchema } from "@waapi/shared";
import { z } from "zod";
import {
  command,
  createSession,
  deleteSession,
  getSessionPublic,
  listSessions,
  renameSession,
  status,
} from "../../services/sessions.js";
import { createSessionKey, listSessionKeys, revokeSessionKey } from "../../services/tokens.js";

const paramsSchema = z.object({ id: z.string().uuid() });

const notFound = () =>
  Object.assign(new Error("Session not found"), { statusCode: 404, code: "NOT_FOUND" });

const routes: FastifyPluginAsync = async (app) => {
  const accountAuth = { preValidation: app.requireAuthType("jwt", "pat") };

  app.post("/", { ...accountAuth, schema: { tags: ["sessions"], body: createSessionBodySchema } }, async (request, reply) =>
    reply
      .code(201)
      .send(
        await createSession(
          app.database,
          request.identity.accountId,
          createSessionBodySchema.parse(request.body).name,
          request.id,
        ),
      ),
  );

  app.get("/", { ...accountAuth, schema: { tags: ["sessions"] } }, async (request) =>
    listSessions(app.database, request.identity.accountId),
  );

  app.get<{ Params: { id: string } }>("/:id", { ...accountAuth, schema: { tags: ["sessions"], params: paramsSchema } }, async (request) =>
    getSessionPublic(
      app.database,
      request.identity.accountId,
      paramsSchema.parse(request.params).id,
    ),
  );

  app.patch<{ Params: { id: string } }>("/:id", { ...accountAuth, schema: { tags: ["sessions"], params: paramsSchema, body: updateSessionBodySchema } }, async (request) =>
    renameSession(
      app.database,
      request.identity.accountId,
      paramsSchema.parse(request.params).id,
      updateSessionBodySchema.parse(request.body).name,
    ),
  );

  app.delete<{ Params: { id: string } }>("/:id", { ...accountAuth, schema: { tags: ["sessions"], params: paramsSchema } }, async (request, reply) => {
    const result = await deleteSession(
      app.database,
      request.identity.accountId,
      paramsSchema.parse(request.params).id,
    );
    return reply.code(202).send(result);
  });

  for (const action of ["connect", "disconnect", "logout"] as const) {
    app.post<{ Params: { id: string } }>(`/:id/${action}`, { ...accountAuth, schema: { tags: ["sessions"], params: paramsSchema } }, async (request, reply) => {
      await command(
        app.database,
        request.identity.accountId,
        paramsSchema.parse(request.params).id,
        action,
        request.id,
      );
      return reply.code(202).send({ queued: true });
    });
  }

  app.get<{ Params: { id: string } }>(
    "/:id/status",
    { preValidation: app.requireAuthType("jwt", "pat", "session_key"), schema: { tags: ["sessions"], params: paramsSchema } },
    async (request) => {
      const id = paramsSchema.parse(request.params).id;
      if (
        request.identity.authType === "session_key" &&
        request.identity.sessionId !== id
      ) {
        throw notFound();
      }
      return status(app.database, request.identity.accountId, id);
    },
  );

  const createKeyBody = z.object({ name: z.string().min(1).max(80) });
  const keyParams = z.object({ id: z.string().uuid(), keyId: z.string().uuid() });

  app.post<{ Params: { id: string } }>(
    "/:id/keys",
    { ...accountAuth, schema: { tags: ["sessions"], params: paramsSchema, body: createKeyBody } },
    async (request, reply) => {
    const body = createKeyBody.parse(request.body);
    return reply
      .code(201)
      .send(
        await createSessionKey(
          app.database,
          request.identity.accountId,
          paramsSchema.parse(request.params).id,
          body.name,
        ),
      );
  });

  app.get<{ Params: { id: string } }>(
    "/:id/keys",
    { ...accountAuth, schema: { tags: ["sessions"], params: paramsSchema } },
    async (request) =>
      listSessionKeys(
        app.database,
        request.identity.accountId,
        paramsSchema.parse(request.params).id,
      ),
  );

  app.delete<{ Params: { id: string; keyId: string } }>(
    "/:id/keys/:keyId",
    { ...accountAuth, schema: { tags: ["sessions"], params: keyParams } },
    async (request, reply) => {
      const parsed = keyParams.parse(request.params);
      await revokeSessionKey(
        app.database,
        request.identity.accountId,
        parsed.id,
        parsed.keyId,
      );
      return reply.code(204).send();
    },
  );
};
export default routes;
