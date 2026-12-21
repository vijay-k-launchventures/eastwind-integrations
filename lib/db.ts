import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@/lib/generated/prisma/client";

// Neon's serverless driver pools over WebSockets, so short-lived Vercel
// functions don't exhaust Postgres connections. Reuse one client per instance,
// created on first use so `next build` doesn't need DATABASE_URL.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function getClient() {
  if (!globalForPrisma.prisma) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Missing environment variable DATABASE_URL");
    globalForPrisma.prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: url }) });
  }
  return globalForPrisma.prisma;
}

export const db = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
