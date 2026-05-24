'use client';

import { Badge } from '@/components/ui/badge';

/**
 * StockBadge Component
 * 
 * Color-coded stock level indicator:
 * - Green: >10 units available (healthy)
 * - Amber/Yellow: 1-10 units (low stock warning)
 * - Red: 0 units (out of stock)
 */

interface StockBadgeProps {
  available: number;
  className?: string;
}

export function StockBadge({ available, className }: StockBadgeProps) {
  if (available === 0) {
    return (
      <Badge
        variant="destructive"
        className={`bg-red-500/20 text-red-400 border-red-500/30 hover:bg-red-500/30 ${className ?? ''}`}
      >
        Out of Stock
      </Badge>
    );
  }

  if (available <= 10) {
    return (
      <Badge
        variant="secondary"
        className={`bg-amber-500/20 text-amber-400 border-amber-500/30 hover:bg-amber-500/30 ${className ?? ''}`}
      >
        Low Stock: {available} left
      </Badge>
    );
  }

  return (
    <Badge
      variant="secondary"
      className={`bg-emerald-500/20 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/30 ${className ?? ''}`}
    >
      In Stock: {available} available
    </Badge>
  );
}
