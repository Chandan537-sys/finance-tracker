import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

const globalForPrisma = globalThis;

if (!globalForPrisma.prisma) {
  // Limit pool size for serverless — prevents connection exhaustion
  // pgbouncer=true in DATABASE_URL disables prepared statements (required for PgBouncer)
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 2,              // max 2 connections in the pool
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  const adapter = new PrismaPg(pool);

  globalForPrisma.prisma = new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });
}

export const prisma = globalForPrisma.prisma;