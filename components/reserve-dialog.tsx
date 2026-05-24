'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

/**
 * ReserveDialog Component
 * 
 * Modal dialog for selecting a warehouse and quantity to reserve.
 * On successful reservation, redirects to the checkout page with
 * the reservation ID.
 */

interface StockInfo {
  warehouseId: string;
  warehouseName: string;
  warehouseLocation: string;
  onHand: number;
  reserved: number;
  available: number;
}

interface ReserveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productId: string;
  productName: string;
  stocks: StockInfo[];
  onReserved?: () => void;
}

export function ReserveDialog({
  open,
  onOpenChange,
  productId,
  productName,
  stocks,
  onReserved,
}: ReserveDialogProps) {
  const router = useRouter();
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedStock = stocks.find((s) => s.warehouseId === selectedWarehouse);
  const maxQuantity = selectedStock?.available ?? 0;

  const handleReserve = async () => {
    if (!selectedWarehouse || quantity < 1) return;

    setIsSubmitting(true);
    try {
      // Generate idempotency key to prevent double-submissions
      const idempotencyKey = crypto.randomUUID();

      const res = await fetch('/api/reservations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          productId,
          warehouseId: selectedWarehouse,
          quantity,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        if (res.status === 409) {
          toast.error('Insufficient Stock', {
            description: data.error || 'Not enough stock available. Someone may have reserved it first.',
          });
        } else {
          toast.error('Reservation Failed', {
            description: data.error || 'An unexpected error occurred.',
          });
        }
        return;
      }

      const reservation = await res.json();
      toast.success('Stock Reserved!', {
        description: `${quantity} unit(s) reserved for 10 minutes. Complete your checkout to confirm.`,
      });

      onReserved?.();
      router.push(`/checkout/${reservation.id}`);
    } catch {
      toast.error('Network Error', {
        description: 'Could not connect to the server. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-zinc-900 border-white/10 text-white sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">Reserve {productName}</DialogTitle>
          <DialogDescription className="text-zinc-400">
            Select a warehouse and quantity. Your reservation will be held for 10 minutes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Warehouse Selection */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-zinc-300">Warehouse</label>
            <div className="space-y-2">
              {stocks.map((stock) => (
                <button
                  key={stock.warehouseId}
                  onClick={() => {
                    setSelectedWarehouse(stock.warehouseId);
                    setQuantity(1);
                  }}
                  disabled={stock.available === 0}
                  className={`w-full flex items-center justify-between p-3 rounded-lg border transition-all duration-200 text-left ${
                    selectedWarehouse === stock.warehouseId
                      ? 'border-purple-500 bg-purple-500/10'
                      : stock.available === 0
                        ? 'border-white/5 bg-white/5 opacity-40 cursor-not-allowed'
                        : 'border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/10'
                  }`}
                >
                  <div>
                    <p className="font-medium text-sm text-white">{stock.warehouseName}</p>
                    <p className="text-xs text-zinc-500">{stock.warehouseLocation}</p>
                  </div>
                  <span className={`text-sm font-semibold tabular-nums ${
                    stock.available === 0 ? 'text-red-400' :
                    stock.available <= 5 ? 'text-amber-400' :
                    'text-emerald-400'
                  }`}>
                    {stock.available} avail.
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Quantity Input */}
          {selectedWarehouse && (
            <div className="space-y-2">
              <label className="text-sm font-medium text-zinc-300">
                Quantity (max: {maxQuantity})
              </label>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  disabled={quantity <= 1}
                  className="border-white/10 bg-white/5 hover:bg-white/10 text-white"
                >
                  −
                </Button>
                <Input
                  type="number"
                  min={1}
                  max={maxQuantity}
                  value={quantity}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    if (!isNaN(val)) {
                      setQuantity(Math.min(Math.max(1, val), maxQuantity));
                    }
                  }}
                  className="w-20 text-center bg-white/5 border-white/10 text-white"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setQuantity(Math.min(maxQuantity, quantity + 1))}
                  disabled={quantity >= maxQuantity}
                  className="border-white/10 bg-white/5 hover:bg-white/10 text-white"
                >
                  +
                </Button>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="border-white/10 bg-transparent text-zinc-400 hover:text-white hover:bg-white/10"
          >
            Cancel
          </Button>
          <Button
            onClick={handleReserve}
            disabled={!selectedWarehouse || quantity < 1 || quantity > maxQuantity || isSubmitting}
            className="bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white"
          >
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <span className="animate-spin h-4 w-4 border-2 border-white/30 border-t-white rounded-full" />
                Reserving...
              </span>
            ) : (
              `Reserve ${quantity} Unit${quantity > 1 ? 's' : ''}`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
