import { shopify } from "@/lib/shopify";

export type ProxyContext = {
  shop: string;
  /** Numeric customer ID, or null for a guest. */
  customerId: string | null;
};

/**
 * Verifies the app proxy `signature` param (HMAC-SHA256 of the sorted query,
 * no separator, repeated keys comma-joined) and returns who is calling.
 * The customer comes only from the signed `logged_in_customer_id`.
 */
export async function verifyAppProxy(url: URL): Promise<ProxyContext | null> {
  const params = url.searchParams;
  if (!params.get("signature") || !params.get("shop")) return null;

  let valid = false;
  try {
    valid = await shopify.utils.validateHmac(params, { signator: "appProxy" });
  } catch {
    valid = false;
  }
  if (!valid) return null;

  const shop = shopify.utils.sanitizeShop(params.get("shop")!);
  if (!shop) return null;

  return { shop, customerId: params.get("logged_in_customer_id") || null };
}
