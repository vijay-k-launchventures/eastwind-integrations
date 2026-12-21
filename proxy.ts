import { NextResponse, type NextRequest } from "next/server";

// Next 16 renamed middleware.ts -> proxy.ts. (Not to be confused with the
// Shopify app proxy, which lives at app/api/proxy.)
//
// Shopify admin only renders the app in its iframe if we allow it via CSP.
const SHOP_RE = /^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/;

export function proxy(request: NextRequest) {
  const shop = request.nextUrl.searchParams.get("shop");
  // Validate before echoing into a header. Without ?shop (e.g. a reload after
  // in-app navigation) fall back to any myshopify domain.
  const shopOrigin = shop && SHOP_RE.test(shop) ? `https://${shop}` : "https://*.myshopify.com";

  const response = NextResponse.next();
  response.headers.set(
    "Content-Security-Policy",
    `frame-ancestors ${shopOrigin} https://admin.shopify.com;`,
  );
  return response;
}

export const config = {
  // Dashboard pages only: skip API routes, Next assets and static files.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
