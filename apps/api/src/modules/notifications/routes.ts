import { createRouter } from "../../lib/router.js";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { notFound } from "../../lib/errors.js";
import { ok } from "../../lib/response.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { parsePaging, pageMeta } from "../../lib/pagination.js";

const router = createRouter();

router.use(requireAuth);

router.get(
  "/",
  validate({ query: z.object({ unreadOnly: z.coerce.boolean().optional(), page: z.coerce.number().optional(), pageSize: z.coerce.number().optional() }) }),
  async (req, res) => {
    const { page, pageSize, skip, take } = parsePaging(req.query as Record<string, unknown>);
    const unreadOnly = (req.query as { unreadOnly?: boolean }).unreadOnly;

    const where = { userId: req.auth!.user.id, ...(unreadOnly ? { readAt: null } : {}) };

    const [items, total, unread] = await Promise.all([
      prisma.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip, take }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId: req.auth!.user.id, readAt: null } }),
    ]);

    ok(res, { notifications: items, meta: pageMeta(page, pageSize, total), unread });
  },
);

router.patch("/:id/read", validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const notification = await prisma.notification.findFirst({ where: { id, userId: req.auth!.user.id } });
  if (!notification) throw notFound("That notification could not be found.");
  if (notification.readAt) {
    ok(res, { notification });
    return;
  }
  const updated = await prisma.notification.update({ where: { id: notification.id }, data: { readAt: new Date() } });
  ok(res, { notification: updated });
});

router.post("/read-all", async (req, res) => {
  const { count } = await prisma.notification.updateMany({
    where: { userId: req.auth!.user.id, readAt: null },
    data: { readAt: new Date() },
  });
  ok(res, { marked: count });
});

export default router;
