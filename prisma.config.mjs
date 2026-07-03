import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  datasource: {
    // directUrl (port 5432) is used by prisma db push / migrate for DDL
    // url (port 6543, PgBouncer) is used by Prisma Client for runtime queries
    url: process.env.DIRECT_URL,
    directUrl: process.env.DATABASE_URL,
  }
});