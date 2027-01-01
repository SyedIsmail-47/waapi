import type { FastifyPluginAsync } from "fastify";
import { upsertWebhookBodySchema } from "@waapi/shared";
import { z } from "zod";
import {
  enqueueDelivery,
  getWebhook,
  listDeliveries,
  removeWebhook,
  replayDelivery,
  testWebhook,
  upsertWebhook,
} from "../../services/webhooks/index.js";

const params = z.object({ id: z.string().uuid() });
const deliveryParams = z.object({ id: z.string().uuid(), deliveryId: z.string().uuid() });
const deliveriesQuery = z.object({
  cursor: z.string().min(1).max(256).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const routes: FastifyPluginAsync = async (app) => {
  const accountAuth = { preValidation: app.requireAuthType("jwt", "pat") };

  app.put<{ Params: { id: string } }>("/:id/webhook", { ...accountAuth, schema: { tags: ["webhooks"], params, body: upsertWebhookBodySchema } }, async (request) =>
    upsertWebhook(
      app.database,
      request.identity.accountId,
      params.parse(request.params).id,
      upsertWebhookBodySchema.parse(request.body),
    ),
  );

  app.get<{ Params: { id: string } }>(
    "/:id/webhook",
    { ...accountAuth, schema: { tags: ["webhooks"], params } },
    async (request) =>
      getWebhook(app.database, request.identity.accountId, params.parse(request.params).id),
  );

  app.delete<{ Params: { id: string } }>(
    "/:id/webhook",
    { ...accountAuth, schema: { tags: ["webhooks"], params } },
    async (request, reply) => {
      await removeWebhook(
        app.database,
        request.identity.accountId,
        params.parse(request.params).id,
      );
      return reply.code(204).send();
    },
  );

  app.post<{ Params: { id: string } }>(
    "/:id/webhook/test",
    { ...accountAuth, schema: { tags: ["webhooks"], params } },
    async (request, reply) => {
      const deliveryId = await testWebhook(
        app.database,
        request.identity.accountId,
        params.parse(request.params).id,
      );
      await enqueueDelivery(deliveryId);
      return reply.code(202).send({ deliveryId, queued: true });
    },
  );

  app.get<{ Params: { id: string } }>(
    "/:id/webhook/deliveries",
    { ...accountAuth, schema: { tags: ["webhooks"], params, querystring: deliveriesQuery } },
    async (request) => {
      const query = deliveriesQuery.parse(request.query);
      return listDeliveries(
        app.database,
        request.identity.accountId,
        params.parse(request.params).id,
        query,
      );
    },
  );

  app.post<{ Params: { id: string; deliveryId: string } }>(
    "/:id/webhook/deliveries/:deliveryId/replay",
    { ...accountAuth, schema: { tags: ["webhooks"], params: deliveryParams } },
    async (request, reply) => {
      const parsed = deliveryParams.parse(request.params);
      const result = await replayDelivery(
        app.database,
        request.identity.accountId,
        parsed.id,
        parsed.deliveryId,
      );
      return reply.code(202).send(result);
    },
  );
};
export default routes;
