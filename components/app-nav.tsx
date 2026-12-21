"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Admin sidebar links; routes App Bridge navigation through the Next router. */
export function AppNav() {
  const router = useRouter();

  useEffect(() => {
    const onNavigate = (event: Event) => {
      const href = (event.target as HTMLElement | null)?.getAttribute("href");
      if (href) router.push(href);
    };
    document.addEventListener("shopify:navigate", onNavigate);
    return () => document.removeEventListener("shopify:navigate", onNavigate);
  }, [router]);

  return (
    <ui-nav-menu>
      <Link href="/" rel="home">Home</Link>
      <Link href="/settings">Settings</Link>
    </ui-nav-menu>
  );
}
