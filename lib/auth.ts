import { connection } from "next/server";
import { RequestedTokenType } from "@shopify/shopify-api";
import { db } from "@/lib/db";
import { shopify, toShopifySession } from "@/lib/shopify";

export class AuthError extends Error {}

/**
 * Verifies the App Bridge session token on an /api/admin/* request and makes
 * sure we hold an offline token for the shop (token exchange on first use, or
 * when the configured scopes changed).
 */
export async function authenticateAdmin(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const sessionToken = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!sessionToken) throw new AuthError("Missing session token");

  let shop: string;
  try {
    const payload = await shopify.session.decodeSessionToken(sessionToken);
    shop = new URL(payload.dest).hostname;
  } catch {
    throw new AuthError("Invalid session token");
  }

  let row = await db.session.findUnique({ where: { shop } });

  if (!row || !shopify.config.scopes?.equals(row.scope)) {
    const { session } = await shopify.auth.tokenExchange({
      shop,
      sessionToken,
      requestedTokenType: RequestedTokenType.OfflineAccessToken,
    });
    const data = { accessToken: session.accessToken!, scope: session.scope ?? "" };
    row = await db.session.upsert({
      where: { shop },
      create: { shop, ...data },
      update: data,
    });
  }

  return { shop, session: toShopifySession(row) };
}

/** Wraps an admin route handler: auth + a 401 App Bridge knows to retry. */
export function withAdmin(
  handler: (req: Request, ctx: Awaited<ReturnType<typeof authenticateAdmin>>) => Promise<Response>,
) {
  return async (req: Request) => {
    // Always per-request (Cache Components): never prerender admin data.
    await connection();
    try {
      const ctx = await authenticateAdmin(req);
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof AuthError) {
        return Response.json(
          { error: err.message },
          { status: 401, headers: { "X-Shopify-Retry-Invalid-Session-Request": "1" } },
        );
      }
      console.error(err);
      return Response.json({ error: "Internal error" }, { status: 500 });
    }
  };
}
