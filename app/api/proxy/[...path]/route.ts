import { z } from "zod";
import { verifyAppProxy, type ProxyContext } from "@/lib/app-proxy";
import { db } from "@/lib/db";
import { productGid, shopify, toNumericId, toShopifySession } from "@/lib/shopify";

// Storefront wishlist API, reached via https://{store}/apps/wishlist/{path}.
// Every response is per-customer: never let Vercel or the browser cache it.
// (Cache Components is on, so `dynamic = 'force-dynamic'` isn't allowed; reading
// the request already makes these handlers run per request.)
const NO_STORE = { "Cache-Control": "no-store, private" };

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: NO_STORE });

const idSchema = z.union([z.string().min(1).max(100), z.number().int().positive()]).transform(toNumericId);

const addSchema = z.object({ productId: idSchema, variantId: idSchema.optional() });
const removeSchema = z.object({ productId: idSchema });
const mergeSchema = z.object({
  items: z.array(z.object({ productId: idSchema, variantId: idSchema.optional() })).max(200),
});

type Params = { params: Promise<{ path: string[] }> };

async function isEnabled(shop: string) {
  const settings = await db.shopSettings.findUnique({ where: { shop } });
  return settings?.enabled ?? true;
}

async function listIds(ctx: ProxyContext & { customerId: string }) {
  const rows = await db.wishlistItem.findMany({
    where: { shop: ctx.shop, customerId: ctx.customerId },
    orderBy: { createdAt: "desc" },
    select: { productId: true },
  });
  return rows.map((r) => r.productId);
}

async function readBody<T>(req: Request, schema: z.ZodType<T>) {
  const raw = await req.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

async function authorize(req: Request) {
  return verifyAppProxy(new URL(req.url));
}

export async function GET(req: Request, { params }: Params) {
  const ctx = await authorize(req);
  if (!ctx) return json({ error: "Invalid signature" }, 401);
  const [action] = (await params).path;

  const enabled = await isEnabled(ctx.shop);

  if (action === "init") {
    if (!ctx.customerId) return json({ enabled, guest: true, items: [] });
    return json({ enabled, guest: false, items: await listIds({ ...ctx, customerId: ctx.customerId }) });
  }

  if (action === "list") {
    if (!ctx.customerId) return json({ guest: true, products: [] });
    const ids = await listIds({ ...ctx, customerId: ctx.customerId });
    return json({ guest: false, products: await fetchProducts(ctx.shop, ids) });
  }

  return json({ error: "Not found" }, 404);
}

export async function POST(req: Request, { params }: Params) {
  const ctx = await authorize(req);
  if (!ctx) return json({ error: "Invalid signature" }, 401);
  const [action] = (await params).path;

  // Guests keep their list in localStorage; tell the theme to carry on.
  if (!ctx.customerId) return json({ guest: true });
  const customerId = ctx.customerId;
  const where = { shop: ctx.shop, customerId };

  switch (action) {
    case "add": {
      const body = await readBody(req, addSchema);
      if (!body) return json({ error: "Invalid body" }, 400);
      await db.wishlistItem.upsert({
        where: { shop_customerId_productId: { ...where, productId: body.productId } },
        create: { ...where, productId: body.productId, variantId: body.variantId },
        update: { variantId: body.variantId },
      });
      break;
    }
    case "remove": {
      const body = await readBody(req, removeSchema);
      if (!body) return json({ error: "Invalid body" }, 400);
      await db.wishlistItem.deleteMany({ where: { ...where, productId: body.productId } });
      break;
    }
    case "merge": {
      const body = await readBody(req, mergeSchema);
      if (!body) return json({ error: "Invalid body" }, 400);
      await db.wishlistItem.createMany({
        data: body.items.map((i) => ({ ...where, productId: i.productId, variantId: i.variantId })),
        skipDuplicates: true,
      });
      break;
    }
    default:
      return json({ error: "Not found" }, 404);
  }

  return json({ ok: true, guest: false, items: await listIds({ ...ctx, customerId }) });
}

type ProductNode = {
  id: string;
  title: string;
  handle: string;
  onlineStoreUrl: string | null;
  featuredMedia: { preview: { image: { url: string; altText: string | null } | null } | null } | null;
  priceRangeV2: { minVariantPrice: { amount: string; currencyCode: string } };
} | null;

async function fetchProducts(shop: string, ids: string[]) {
  if (ids.length === 0) return [];
  const row = await db.session.findUnique({ where: { shop } });
  if (!row) return [];

  const client = new shopify.clients.Graphql({ session: toShopifySession(row) });
  const { data } = await client.request<{ nodes: ProductNode[] }>(
    `query WishlistProducts($ids: [ID!]!) {
      nodes(ids: $ids) {
        ... on Product {
          id title handle onlineStoreUrl
          featuredMedia { preview { image { url altText } } }
          priceRangeV2 { minVariantPrice { amount currencyCode } }
        }
      }
    }`,
    { variables: { ids: ids.slice(0, 250).map(productGid) } },
  );

  return (data?.nodes ?? [])
    .filter((n): n is NonNullable<ProductNode> => Boolean(n?.id))
    .map((n) => ({
      id: toNumericId(n.id),
      title: n.title,
      handle: n.handle,
      url: n.onlineStoreUrl ?? `/products/${n.handle}`,
      image: n.featuredMedia?.preview?.image ?? null,
      price: n.priceRangeV2.minVariantPrice,
    }));
}
