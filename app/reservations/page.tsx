'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ReservationCard } from '@/components/reservation-card';
import { Button } from '@/components/ui/button';

/**
 * Reservations Dashboard
 * 
 * Lists all reservations with filtering by status.
 * Clicking a pending reservation navigates to the checkout page.
 */

interface Reservation {
  id: string;
  productId: string;
  warehouseId: string;
  productName: string;
  warehouseName: string;
  quantity: number;
  status: string;
  expiresAt: string;
  createdAt: string;
}

const statusFilters = [
  { value: 'all', label: 'All', icon: '📊' },
  { value: 'pending', label: 'Pending', icon: '⏳' },
  { value: 'confirmed', label: 'Confirmed', icon: '✅' },
  { value: 'released', label: 'Released', icon: '🔓' },
];

export default function ReservationsPage() {
  const router = useRouter();
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  const fetchReservations = useCallback(async () => {
    try {
      const res = await fetch('/api/reservations');
      if (!res.ok) throw new Error('Failed to fetch');
      const data = await res.json();
      setReservations(data);
    } catch (err) {
      console.error('Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReservations();
    const interval = setInterval(fetchReservations, 5000);
    return () => clearInterval(interval);
  }, [fetchReservations]);

  const filtered = filter === 'all'
    ? reservations
    : reservations.filter((r) => r.status === filter);

  const counts = {
    all: reservations.length,
    pending: reservations.filter((r) => r.status === 'pending').length,
    confirmed: reservations.filter((r) => r.status === 'confirmed').length,
    released: reservations.filter((r) => r.status === 'released').length,
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2">Reservations</h1>
        <p className="text-zinc-400">
          Track and manage all stock reservations.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-6">
        {statusFilters.map((sf) => (
          <Button
            key={sf.value}
            variant="outline"
            size="sm"
            onClick={() => setFilter(sf.value)}
            className={`transition-all duration-200 ${
              filter === sf.value
                ? 'border-purple-500/50 bg-purple-500/10 text-white'
                : 'border-white/10 bg-transparent text-zinc-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <span className="mr-1.5">{sf.icon}</span>
            {sf.label}
            <span className="ml-1.5 text-xs opacity-60 tabular-nums">
              ({counts[sf.value as keyof typeof counts]})
            </span>
          </Button>
        ))}
      </div>

      {/* Loading */}
      {loading && (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-zinc-900/50 border border-white/5 animate-pulse" />
          ))}
        </div>
      )}

      {/* Reservations List */}
      {!loading && filtered.length > 0 && (
        <div className="space-y-3">
          {filtered.map((res) => (
            <ReservationCard
              key={res.id}
              {...res}
              onClick={() => router.push(`/checkout/${res.id}`)}
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && filtered.length === 0 && (
        <div className="text-center py-16 rounded-xl border border-white/5 bg-zinc-900/30">
          <p className="text-4xl mb-4">📋</p>
          <p className="text-zinc-400 text-lg">
            {filter === 'all'
              ? 'No reservations yet'
              : `No ${filter} reservations`}
          </p>
          <p className="text-zinc-600 text-sm mt-1">
            Reserve some products to see them here.
          </p>
          <Button
            onClick={() => router.push('/')}
            className="mt-4 bg-gradient-to-r from-purple-600 to-blue-600"
          >
            Browse Products
          </Button>
        </div>
      )}

      {/* Manual Cron Trigger (Dev Tool) */}
      {!loading && reservations.some((r) => r.status === 'pending') && (
        <div className="mt-8 pt-6 border-t border-white/5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-zinc-500 font-medium">Developer Tool</p>
              <p className="text-xs text-zinc-600">Manually trigger the expiry cleanup cron job</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                const res = await fetch('/api/cron/release-expired');
                const data = await res.json();
                alert(`Released ${data.releasedCount} expired reservations`);
                fetchReservations();
              }}
              className="border-white/10 bg-transparent text-zinc-500 hover:text-white hover:bg-white/5 text-xs"
            >
              🔄 Run Cleanup
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
