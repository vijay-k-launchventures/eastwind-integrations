"use client";

import { useEffect, useState } from "react";

export default function Settings() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d: { enabled: boolean }) => setEnabled(d.enabled));
  }, []);

  async function save() {
    setSaving(true);
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    setSaving(false);
    shopify.toast.show(res.ok ? "Settings saved" : "Could not save settings", { isError: !res.ok });
  }

  return (
    <s-page heading="Settings">
      <s-section heading="Storefront">
        {enabled === null ? (
          <s-spinner accessibilityLabel="Loading" />
        ) : (
          <s-stack gap="base">
            <s-switch
              label="Show wishlist buttons on the storefront"
              details="The theme reads this from /apps/wishlist/init and hides the buttons when it's off."
              checked={enabled}
              onChange={(e) => setEnabled(e.currentTarget.checked)}
            />
            <s-button variant="primary" loading={saving} onClick={save}>
              Save
            </s-button>
          </s-stack>
        )}
      </s-section>
    </s-page>
  );
}
