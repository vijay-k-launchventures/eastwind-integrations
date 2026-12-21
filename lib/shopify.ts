import "@shopify/shopify-api/adapters/web-api";
import { ApiVersion, Session, shopifyApi } from "@shopify/shopify-api";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export const shopify = shopifyApi({
  apiKey: required("SHOPIFY_API_KEY"),
  apiSecretKey: required("SHOPIFY_API_SECRET"),
  scopes: required("SCOPES").split(","),
  hostName: new URL(required("APP_URL")).host,
  apiVersion: ApiVersion.October26,
  isEmbeddedApp: true,
});

/** Builds a library Session from our stored offline token row. */
export function toShopifySession(row: { shop: string; accessToken: string; scope: string }) {
  return new Session({
    id: shopify.session.getOfflineId(row.shop),
    shop: row.shop,
    state: "",
    isOnline: false,
    accessToken: row.accessToken,
    scope: row.scope,
  });
}

/** Accepts "123" or "gid://shopify/Product/123" and returns "123". */
export function toNumericId(id: string | number): string {
  const s = String(id);
  return s.includes("/") ? s.slice(s.lastIndexOf("/") + 1) : s;
}

export const productGid = (id: string) => `gid://shopify/Product/${toNumericId(id)}`;
export const customerGid = (id: string) => `gid://shopify/Customer/${toNumericId(id)}`;
