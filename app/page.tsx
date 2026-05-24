'use client';

import { useEffect, useState, useCallback } from 'react';
import { ProductCard } from '@/components/product-card';

/**
 * Product Dashboard (Home Page)
 * 
 * Fetches products with computed availability from /api/products.
 * Polls every 5 seconds for real-time stock updates (simulating SWR).
 * 
 * INTERVIEW NOTE: In production, you'd use SWR or React Query for:
 * - Automatic revalidation on focus
 * - Deduplication of requests
 * - Optimistic updates
 * Here we use a simple polling approach for clarity.
 */

interface StockInfo {
  warehouseId: string;
  warehouseName: string;
  warehouseLocation: string;
  onHand: number;
  reserved: number;
  available: number;
}

interface Product {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  price: number;
  totalOnHand: number;
  totalAvailable: number;
  stocks: StockInfo[];
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProducts = useCallback(async () => {
    try {
      const res = await fetch('/api/products');
      if (!res.ok) throw new Error('Failed to fetch products');
      const data = await res.json();
      setProducts(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();

    // Poll every 5 seconds for real-time updates
    const interval = setInterval(fetchProducts, 5000);
    return () => clearInterval(interval);
  }, [fetchProducts]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2">
          Product Inventory
        </h1>
        <p className="text-zinc-400">
          Real-time stock levels across all warehouses. Reserve items to hold them for 10 minutes.
        </p>
        <div className="flex items-center gap-4 mt-4">
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Live — updates every 5s
          </div>
          <div className="text-xs text-zinc-600">
            {products.length} products • {products.reduce((sum, p) => sum + p.stocks.length, 0)} stock entries
          </div>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => (
            <div
              key={i}
              className="h-72 rounded-xl bg-zinc-900/50 border border-white/5 animate-pulse"
            />
          ))}
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-6 text-center">
          <p className="text-red-400 font-medium">Failed to load products</p>
          <p className="text-red-400/60 text-sm mt-1">{error}</p>
          <button
            onClick={fetchProducts}
            className="mt-4 px-4 py-2 rounded-lg bg-red-500/20 text-red-400 text-sm hover:bg-red-500/30 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Product Grid */}
      {!loading && !error && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              {...product}
              onReserved={fetchProducts}
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && products.length === 0 && (
        <div className="text-center py-16">
          <p className="text-4xl mb-4">📦</p>
          <p className="text-zinc-400 text-lg">No products found</p>
          <p className="text-zinc-600 text-sm mt-1">
            Run <code className="text-purple-400">npx prisma db seed</code> to populate the database.
          </p>
        </div>
      )}
    </div>
  );
}
