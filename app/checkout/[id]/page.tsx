'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { CountdownTimer } from '@/components/countdown-timer';
import { toast } from 'sonner';

/**
 * Checkout Page
 * 
 * Displays a single reservation with:
 * - Live countdown timer (expiresAt → now)
 * - Confirm and Cancel buttons
 * - Error handling for 409 (stock conflict) and 410 (expired)
 * 
 * INTERVIEW NOTE: The countdown uses setInterval for 1-second updates.
 * When the timer hits 0, the UI disables the confirm button and shows
 * an expired state. The user can still cancel (release) an expired
 * pending reservation to clean up the database.
 */

interface Reservation {
  id: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  status: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export default function CheckoutPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [productName, setProductName] = useState('');
  const [warehouseName, setWarehouseName] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [isExpired, setIsExpired] = useState(false);

  const fetchReservation = useCallback(async () => {
    try {
      const res = await fetch('/api/reservations');
      if (!res.ok) throw new Error('Failed to fetch');
      const data = await res.json();
      const found = data.find((r: Reservation & { productName: string; warehouseName: string }) => r.id === id);
      if (found) {
        setReservation(found);
        setProductName(found.productName || 'Unknown Product');
        setWarehouseName(found.warehouseName || 'Unknown Warehouse');
        setIsExpired(new Date(found.expiresAt) < new Date());
      }
    } catch (err) {
      console.error('Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchReservation();
  }, [fetchReservation]);

  const handleConfirm = async () => {
    setActionLoading('confirm');
    try {
      const res = await fetch(`/api/reservations/${id}/confirm`, {
        method: 'POST',
      });

      if (res.status === 410) {
        toast.error('Reservation Expired', {
          description: 'This reservation has expired. The stock has been released.',
        });
        setIsExpired(true);
        await fetchReservation();
        return;
      }

      if (res.status === 409) {
        const data = await res.json();
        toast.error('Cannot Confirm', { description: data.error });
        return;
      }

      if (!res.ok) {
        toast.error('Error', { description: 'Failed to confirm reservation.' });
        return;
      }

      toast.success('Reservation Confirmed! ✅', {
        description: 'Your stock has been permanently reserved.',
      });
      await fetchReservation();
    } catch {
      toast.error('Network Error', { description: 'Could not connect to server.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRelease = async () => {
    setActionLoading('release');
    try {
      const res = await fetch(`/api/reservations/${id}/release`, {
        method: 'POST',
      });

      if (!res.ok) {
        const data = await res.json();
        toast.error('Release Failed', { description: data.error });
        return;
      }

      toast.success('Reservation Released', {
        description: 'Stock has been returned to inventory.',
      });
      router.push('/');
    } catch {
      toast.error('Network Error', { description: 'Could not connect to server.' });
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-48 rounded bg-zinc-800" />
          <div className="h-64 rounded-xl bg-zinc-900/50 border border-white/5" />
        </div>
      </div>
    );
  }

  if (!reservation) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-4xl mb-4">🔍</p>
        <h2 className="text-xl font-bold text-white mb-2">Reservation Not Found</h2>
        <p className="text-zinc-400 mb-6">
          This reservation may have been released or doesn&apos;t exist.
        </p>
        <Button
          onClick={() => router.push('/')}
          className="bg-gradient-to-r from-purple-600 to-blue-600"
        >
          Back to Products
        </Button>
      </div>
    );
  }

  const isPending = reservation.status === 'pending';
  const isConfirmed = reservation.status === 'confirmed';
  const isReleased = reservation.status === 'released';

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      {/* Back button */}
      <button
        onClick={() => router.push('/')}
        className="flex items-center gap-2 text-sm text-zinc-500 hover:text-white transition-colors mb-6"
      >
        ← Back to Products
      </button>

      <Card className="border-white/10 bg-gradient-to-br from-zinc-900/80 to-zinc-950/80 backdrop-blur-xl overflow-hidden">
        {/* Status gradient bar */}
        <div className={`h-1 ${
          isConfirmed ? 'bg-gradient-to-r from-emerald-500 to-green-500' :
          isReleased ? 'bg-gradient-to-r from-zinc-600 to-zinc-500' :
          isExpired ? 'bg-gradient-to-r from-red-500 to-orange-500' :
          'bg-gradient-to-r from-purple-500 to-blue-500'
        }`} />

        <CardHeader className="text-center pb-2">
          <div className="mb-4">
            {isConfirmed ? (
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-500/20 mb-3">
                <span className="text-3xl">✅</span>
              </div>
            ) : isReleased ? (
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-zinc-500/20 mb-3">
                <span className="text-3xl">🔓</span>
              </div>
            ) : isExpired ? (
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-red-500/20 mb-3">
                <span className="text-3xl">⏰</span>
              </div>
            ) : (
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-purple-500/20 mb-3">
                <span className="text-3xl">🛒</span>
              </div>
            )}
          </div>

          <h1 className="text-2xl font-bold text-white">
            {isConfirmed ? 'Reservation Confirmed' :
             isReleased ? 'Reservation Released' :
             isExpired ? 'Reservation Expired' :
             'Complete Your Reservation'}
          </h1>

          <Badge className={`mt-2 ${
            isConfirmed ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' :
            isReleased ? 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30' :
            isExpired ? 'bg-red-500/20 text-red-400 border-red-500/30' :
            'bg-amber-500/20 text-amber-400 border-amber-500/30'
          }`}>
            {isExpired ? 'Expired' : reservation.status.charAt(0).toUpperCase() + reservation.status.slice(1)}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Countdown Timer (only for pending, non-expired) */}
          {isPending && !isExpired && (
            <div className="text-center py-4 rounded-xl bg-white/5 border border-white/5">
              <p className="text-xs text-zinc-500 uppercase tracking-wider mb-2">Time Remaining</p>
              <CountdownTimer
                expiresAt={reservation.expiresAt}
                onExpired={() => setIsExpired(true)}
              />
              <p className="text-xs text-zinc-600 mt-2">Confirm before time runs out</p>
            </div>
          )}

          <Separator className="bg-white/10" />

          {/* Reservation Details */}
          <div className="space-y-3">
            <DetailRow label="Product" value={productName} />
            <DetailRow label="Warehouse" value={warehouseName} />
            <DetailRow label="Quantity" value={`${reservation.quantity} unit(s)`} />
            <DetailRow label="Reservation ID" value={reservation.id} mono />
            <DetailRow
              label="Created"
              value={new Date(reservation.createdAt).toLocaleString()}
            />
            <DetailRow
              label="Expires"
              value={new Date(reservation.expiresAt).toLocaleString()}
            />
          </div>

          <Separator className="bg-white/10" />

          {/* Action Buttons */}
          {isPending && !isExpired && (
            <div className="flex gap-3">
              <Button
                onClick={handleRelease}
                variant="outline"
                className="flex-1 border-white/10 bg-transparent text-zinc-400 hover:text-white hover:bg-white/10"
                disabled={actionLoading !== null}
              >
                {actionLoading === 'release' ? (
                  <span className="flex items-center gap-2">
                    <span className="animate-spin h-4 w-4 border-2 border-white/30 border-t-white rounded-full" />
                    Releasing...
                  </span>
                ) : (
                  'Cancel Reservation'
                )}
              </Button>
              <Button
                onClick={handleConfirm}
                className="flex-1 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white"
                disabled={actionLoading !== null}
              >
                {actionLoading === 'confirm' ? (
                  <span className="flex items-center gap-2">
                    <span className="animate-spin h-4 w-4 border-2 border-white/30 border-t-white rounded-full" />
                    Confirming...
                  </span>
                ) : (
                  'Confirm Reservation ✓'
                )}
              </Button>
            </div>
          )}

          {isPending && isExpired && (
            <div className="space-y-3">
              <p className="text-center text-sm text-red-400/80">
                This reservation has expired. The stock may have been released.
              </p>
              <Button
                onClick={handleRelease}
                variant="outline"
                className="w-full border-red-500/20 text-red-400 hover:bg-red-500/10"
                disabled={actionLoading !== null}
              >
                Release Expired Reservation
              </Button>
            </div>
          )}

          {(isConfirmed || isReleased) && (
            <Button
              onClick={() => router.push('/')}
              className="w-full bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500"
            >
              Back to Products
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-zinc-500">{label}</span>
      <span
        className={`text-sm text-white ${
          mono ? 'font-mono text-xs text-zinc-400 max-w-[200px] truncate' : ''
        }`}
      >
        {value}
      </span>
    </div>
  );
}
