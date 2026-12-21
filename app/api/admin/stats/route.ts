import { withAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { customerGid, productGid, shopify, toNumericId } from "@/lib/shopify";

type Node =
  | { __typename: "Product"; id: string; title: string; featuredMedia: { preview: { image: { url: string } | null } | null } | null }
  | { __typename: "Customer"; id: string; displayName: string }
  | null;

export const GET = withAdmin(async (_req, { shop, session }) => {
  const [totalItems, customers, top, recent] = await Promise.all([
    db.wishlistItem.count({ where: { shop } }),
    db.wishlistItem.groupBy({ by: ["customerId"], where: { shop } }).then((r) => r.length),
    db.wishlistItem.groupBy({
      by: ["productId"],
      where: { shop },
      _count: { productId: true },
      orderBy: { _count: { productId: "desc" } },
      take: 10,
    }),
    db.wishlistItem.findMany({ where: { shop }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);

  // Resolve titles, images and customer names in a single Admin GraphQL call.
  const ids = [
    ...new Set([
      ...top.map((t) => productGid(t.productId)),
      ...recent.map((r) => productGid(r.productId)),
      ...recent.map((r) => customerGid(r.customerId)),
    ]),
  ];
  const lookup = new Map<string, NonNullable<Node>>();
  if (ids.length) {
    const client = new shopify.clients.Graphql({ session });
    const { data } = await client.request<{ nodes: Node[] }>(
      `query Lookup($ids: [ID!]!) {
        nodes(ids: $ids) {
          __typename
          ... on Product { id title featuredMedia { preview { image { url } } } }
          ... on Customer { id displayName }
        }
      }`,
      { variables: { ids } },
    );
    for (const n of data?.nodes ?? []) if (n?.id) lookup.set(n.id, n);
  }

  const product = (id: string) => {
    const n = lookup.get(productGid(id));
    return n?.__typename === "Product"
      ? { title: n.title, image: n.featuredMedia?.preview?.image?.url ?? null }
      : { title: `Product ${id} (deleted?)`, image: null };
  };

  return Response.json({
    totalItems,
    customers,
    topProducts: top.map((t) => ({ productId: t.productId, count: t._count.productId, ...product(t.productId) })),
    recent: recent.map((r) => {
      const c = lookup.get(customerGid(r.customerId));
      return {
        id: r.id,
        productId: r.productId,
        productTitle: product(r.productId).title,
        customer: c?.__typename === "Customer" ? c.displayName : `Customer ${toNumericId(r.customerId)}`,
        createdAt: r.createdAt.toISOString(),
      };
    }),
  });
});
