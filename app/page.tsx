"use client";

import { useEffect, useState } from "react";

type Stats = {
  totalItems: number;
  customers: number;
  topProducts: { productId: string; title: string; image: string | null; count: number }[];
  recent: { id: string; productTitle: string; customer: string; createdAt: string }[];
};

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // App Bridge adds `Authorization: Bearer <session token>` to same-origin fetches.
    fetch("/api/admin/stats")
      .then(async (r) => (r.ok ? setStats(await r.json()) : setError(`Request failed (${r.status})`)))
      .catch(() => setError("Could not load stats"));
  }, []);

  return (
    <s-page heading="Wishlist">
      {error && <s-banner tone="critical">{error}</s-banner>}
      {!stats && !error && <s-spinner accessibilityLabel="Loading" />}

      {stats && (
        <>
          <s-section heading="Overview">
            <s-stack direction="inline" gap="large-200">
              <Metric label="Wishlist adds" value={stats.totalItems} />
              <Metric label="Customers with a wishlist" value={stats.customers} />
            </s-stack>
          </s-section>

          <s-section heading="Most wishlisted products">
            {stats.topProducts.length === 0 ? (
              <s-paragraph>No wishlist activity yet.</s-paragraph>
            ) : (
              <s-table>
                <s-table-header-row>
                  <s-table-header>Product</s-table-header>
                  <s-table-header format="numeric">Wishlists</s-table-header>
                </s-table-header-row>
                <s-table-body>
                  {stats.topProducts.map((p) => (
                    <s-table-row key={p.productId}>
                      <s-table-cell>
                        <s-stack direction="inline" gap="small" alignItems="center">
                          {p.image && <s-thumbnail src={p.image} alt={p.title} size="small" />}
                          <s-text>{p.title}</s-text>
                        </s-stack>
                      </s-table-cell>
                      <s-table-cell>{p.count}</s-table-cell>
                    </s-table-row>
                  ))}
                </s-table-body>
              </s-table>
            )}
          </s-section>

          <s-section heading="Recent activity">
            {stats.recent.length === 0 ? (
              <s-paragraph>Nothing yet.</s-paragraph>
            ) : (
              <s-table>
                <s-table-header-row>
                  <s-table-header>Customer</s-table-header>
                  <s-table-header>Product</s-table-header>
                  <s-table-header>Added</s-table-header>
                </s-table-header-row>
                <s-table-body>
                  {stats.recent.map((r) => (
                    <s-table-row key={r.id}>
                      <s-table-cell>{r.customer}</s-table-cell>
                      <s-table-cell>{r.productTitle}</s-table-cell>
                      <s-table-cell>{new Date(r.createdAt).toLocaleString()}</s-table-cell>
                    </s-table-row>
                  ))}
                </s-table-body>
              </s-table>
            )}
          </s-section>
        </>
      )}
    </s-page>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <s-stack gap="small-200">
      <s-text color="subdued">{label}</s-text>
      <s-heading>{value.toLocaleString()}</s-heading>
    </s-stack>
  );
}
