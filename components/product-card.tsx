'use client';

import { useState } from 'react';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StockBadge } from '@/components/stock-badge';
import { ReserveDialog } from '@/components/reserve-dialog';

/**
 * ProductCard Component
 * 
 * Displays a product with stock information per warehouse.
 * Includes a "Reserve" button that opens a dialog to select
 * quantity and warehouse.
 */

interface StockInfo {
  warehouseId: string;
  warehouseName: string;
  warehouseLocation: string;
  onHand: number;
  reserved: number;
  available: number;
}

interface ProductCardProps {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  price: number;
  totalOnHand: number;
  totalAvailable: number;
  stocks: StockInfo[];
  onReserved?: () => void;
}

export function ProductCard({
  id,
  name,
  description,
  price,
  totalAvailable,
  stocks,
  onReserved,
}: ProductCardProps) {
  const [dialogOpen, setDialogOpen] = useState(false);

  // Icon based on product name
  const getProductIcon = (productName: string) => {
    const lower = productName.toLowerCase();
    if (lower.includes('macbook') || lower.includes('laptop')) return '💻';
    if (lower.includes('headphone') || lower.includes('sony')) return '🎧';
    if (lower.includes('iphone') || lower.includes('phone')) return '📱';
    if (lower.includes('tab') || lower.includes('ipad')) return '📋';
    if (lower.includes('drone') || lower.includes('dji')) return '🚁';
    if (lower.includes('mouse') || lower.includes('logitech')) return '🖱️';
    return '📦';
  };

  return (
    <>
      <Card className="group relative overflow-hidden border-white/10 bg-gradient-to-br from-zinc-900/80 to-zinc-950/80 backdrop-blur-xl transition-all duration-300 hover:border-white/20 hover:shadow-lg hover:shadow-purple-500/5 hover:-translate-y-1">
        {/* Gradient accent line */}
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-purple-500/50 to-transparent" />
        
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <span className="text-3xl">{getProductIcon(name)}</span>
              <div>
                <h3 className="font-semibold text-lg text-white leading-tight">{name}</h3>
                <p className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-blue-400 mt-1">
                  ${price.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </p>
              </div>
            </div>
            <StockBadge available={totalAvailable} />
          </div>
        </CardHeader>

        <CardContent className="pb-3">
          {description && (
            <p className="text-sm text-zinc-400 mb-4 line-clamp-2">{description}</p>
          )}

          {/* Warehouse stock breakdown */}
          <div className="space-y-2">
            <p className="text-xs text-zinc-500 font-medium uppercase tracking-wider">Stock by Warehouse</p>
            {stocks.map((stock) => (
              <div
                key={stock.warehouseId}
                className="flex items-center justify-between py-1.5 px-3 rounded-lg bg-white/5 text-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500">📍</span>
                  <span className="text-zinc-300">{stock.warehouseName}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-zinc-500 text-xs">
                    {stock.onHand} on hand
                  </span>
                  <span className={`font-semibold tabular-nums ${
                    stock.available === 0 ? 'text-red-400' :
                    stock.available <= 5 ? 'text-amber-400' :
                    'text-emerald-400'
                  }`}>
                    {stock.available}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>

        <CardFooter className="pt-2">
          <Button
            onClick={() => setDialogOpen(true)}
            disabled={totalAvailable === 0}
            className="w-full bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-medium transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {totalAvailable === 0 ? 'Out of Stock' : 'Reserve Stock'}
          </Button>
        </CardFooter>
      </Card>

      <ReserveDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        productId={id}
        productName={name}
        stocks={stocks}
        onReserved={() => {
          setDialogOpen(false);
          onReserved?.();
        }}
      />
    </>
  );
}
