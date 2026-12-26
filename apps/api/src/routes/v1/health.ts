import type { FastifyPluginAsync } from "fastify";
import { sql } from "drizzle-orm";
import { redis } from "../../services/queues.js";

const routes: FastifyPluginAsync = async (app) => {
  app.get("/health", { schema: { tags: ["health"] } }, async () => ({ status: "ok" }));
  app.get("/ready", { schema: { tags: ["health"] } }, async (request, reply) => {
    try {
      await Promise.all([app.database.db.execute(sql`select 1`), redis.ping()]);
      return { status: "ready" };
    } catch {
      return reply.code(503).send({
        error: { code: "NOT_READY", message: "Not ready", requestId: request.id },
      });
    }
  });
};
export default routes;
