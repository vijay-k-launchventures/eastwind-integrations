import { db } from "@/lib/db";
import { shopify, toNumericId } from "@/lib/shopify";

// One endpoint for app/uninstalled, products/delete and the three mandatory
// compliance topics. Point all of them here from the app dashboard.
export async function POST(req: Request) {
  // HMAC must be computed over the exact raw bytes, so read text first.
  const rawBody = await req.text();
  const check = await shopify.webhooks.validate({ rawBody, rawRequest: req });
  if (!check.valid) return new Response("Unauthorized", { status: 401 });

  const shop = check.domain;
  const topic = check.topic.toUpperCase().replace(/\//g, "_");
  const payload = JSON.parse(rawBody || "{}");

  try {
    switch (topic) {
      case "APP_UNINSTALLED":
        await db.session.deleteMany({ where: { shop } });
        break;

      case "CUSTOMERS_REDACT": {
        const customerId = String(payload.customer?.id ?? "");
        if (customerId) await db.wishlistItem.deleteMany({ where: { shop, customerId } });
        break;
      }

      case "SHOP_REDACT":
        await db.$transaction([
          db.wishlistItem.deleteMany({ where: { shop } }),
          db.shopSettings.deleteMany({ where: { shop } }),
          db.session.deleteMany({ where: { shop } }),
        ]);
        break;

      case "CUSTOMERS_DATA_REQUEST": {
        const customerId = String(payload.customer?.id ?? "");
        const items = await db.wishlistItem.findMany({
          where: { shop, customerId },
          select: { productId: true, variantId: true, createdAt: true },
        });
        // Shopify expects you to send this to the merchant; we log it for the
        // data_request record. Replace with email/export if needed.
        console.info("customers/data_request", { shop, customerId, items });
        break;
      }

      case "PRODUCTS_DELETE":
        if (payload.id) await db.wishlistItem.deleteMany({ where: { shop, productId: toNumericId(payload.id) } });
        break;

      default:
        console.warn("Unhandled webhook topic", topic);
    }
  } catch (err) {
    // Still 200: a retry won't fix a bug, and Shopify flags apps that fail
    // compliance webhooks. Log so it can be fixed.
    console.error("Webhook handler failed", topic, err);
  }

  return new Response(null, { status: 200 });
}
