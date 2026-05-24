import { PrismaClient } from '@prisma/client';

/**
 * Prisma Client Singleton
 * 
 * WHY: In development, Next.js hot-reloads modules on every change.
 * Without a singleton, each reload creates a NEW PrismaClient instance,
 * quickly exhausting the database connection pool (default: 10 connections).
 * 
 * HOW: We store the client on `globalThis` (which persists across hot reloads)
 * and only create a new instance if one doesn't already exist.
 * 
 * In production, this is a simple single-instance pattern since there's no
 * hot reload — each serverless function gets its own module scope.
 */

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
