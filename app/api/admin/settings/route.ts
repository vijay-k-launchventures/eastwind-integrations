import { z } from "zod";
import { withAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

const schema = z.object({ enabled: z.boolean() });

export const GET = withAdmin(async (_req, { shop }) => {
  const settings = await db.shopSettings.findUnique({ where: { shop } });
  return Response.json({ enabled: settings?.enabled ?? true });
});

export const PUT = withAdmin(async (req, { shop }) => {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid body" }, { status: 400 });
  const settings = await db.shopSettings.upsert({
    where: { shop },
    create: { shop, ...parsed.data },
    update: parsed.data,
  });
  return Response.json({ enabled: settings.enabled });
});
