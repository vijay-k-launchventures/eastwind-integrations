import "@shopify/shopify-api/adapters/web-api";
import { ApiVersion, Session, shopifyApi } from "@shopify/shopify-api";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

// APP_URL wins; on Vercel fall back to the project's production domain, which
// Vercel sets for every deployment (never a preview URL).
function appUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL;
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercelHost) return `https://${vercelHost}`;
  throw new Error("Missing environment variable APP_URL");
}

function createShopify() {
  return shopifyApi({
    apiKey: required("SHOPIFY_API_KEY"),
    apiSecretKey: required("SHOPIFY_API_SECRET"),
    scopes: required("SCOPES").split(","),
    hostName: new URL(appUrl()).host,
    apiVersion: ApiVersion.October26,
    isEmbeddedApp: true,
  });
}

type Shopify = ReturnType<typeof createShopify>;
let instance: Shopify | undefined;

// Created on first use, not at import: `next build` evaluates route modules
// and must not need the app's secrets.
export const shopify = new Proxy({} as Shopify, {
  get(_target, prop) {
    instance ??= createShopify();
    return Reflect.get(instance, prop, instance);
  },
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
