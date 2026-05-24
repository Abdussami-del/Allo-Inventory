'use client';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { formatDistanceToNow } from 'date-fns';

/**
 * ReservationCard Component
 * 
 * Displays a reservation with status badge, product/warehouse info,
 * quantity, and time information.
 */

interface ReservationCardProps {
  id: string;
  productName: string;
  warehouseName: string;
  quantity: number;
  status: string;
  expiresAt: string;
  createdAt: string;
  onClick?: () => void;
}

const statusConfig: Record<string, { label: string; className: string }> = {
  pending: {
    label: 'Pending',
    className: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  },
  confirmed: {
    label: 'Confirmed',
    className: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  },
  released: {
    label: 'Released',
    className: 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30',
  },
};

export function ReservationCard({
  id,
  productName,
  warehouseName,
  quantity,
  status,
  expiresAt,
  createdAt,
  onClick,
}: ReservationCardProps) {
  const config = statusConfig[status] ?? statusConfig.pending;
  const isExpired = status === 'pending' && new Date(expiresAt) < new Date();
  const isPending = status === 'pending' && !isExpired;

  return (
    <Card
      className={`border-white/10 bg-gradient-to-br from-zinc-900/80 to-zinc-950/80 backdrop-blur-xl transition-all duration-200 ${
        isPending ? 'cursor-pointer hover:border-purple-500/30 hover:-translate-y-0.5' : ''
      }`}
      onClick={isPending ? onClick : undefined}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h4 className="font-semibold text-white">{productName}</h4>
            <p className="text-sm text-zinc-500">{warehouseName}</p>
          </div>
          <Badge className={config.className}>
            {isExpired ? 'Expired' : config.label}
          </Badge>
        </div>

        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-4">
            <span className="text-zinc-400">
              Qty: <span className="text-white font-semibold">{quantity}</span>
            </span>
            <span className="text-zinc-600">|</span>
            <span className="text-zinc-500 text-xs font-mono">
              {id.slice(0, 8)}...
            </span>
          </div>
          <span className="text-zinc-500 text-xs">
            {formatDistanceToNow(new Date(createdAt), { addSuffix: true })}
          </span>
        </div>

        {isPending && (
          <div className="mt-2 pt-2 border-t border-white/5">
            <p className="text-xs text-amber-400/80">
              ⏱ Expires {formatDistanceToNow(new Date(expiresAt), { addSuffix: true })}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
