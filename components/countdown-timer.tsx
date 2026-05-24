'use client';

import { useEffect, useState } from 'react';

/**
 * CountdownTimer Component
 * 
 * Displays a live countdown from `expiresAt` to now.
 * Updates every second using setInterval.
 * 
 * INTERVIEW NOTE: We use setInterval (not setTimeout) for consistent
 * 1-second updates. The timer auto-cleans up via the useEffect cleanup
 * function to prevent memory leaks when the component unmounts.
 */

interface CountdownTimerProps {
  expiresAt: string | Date;
  onExpired?: () => void;
  className?: string;
}

export function CountdownTimer({ expiresAt, onExpired, className }: CountdownTimerProps) {
  const [timeLeft, setTimeLeft] = useState<{
    minutes: number;
    seconds: number;
    totalSeconds: number;
  }>({ minutes: 0, seconds: 0, totalSeconds: 0 });

  const [isExpired, setIsExpired] = useState(false);

  useEffect(() => {
    const targetTime = new Date(expiresAt).getTime();

    const calculateTimeLeft = () => {
      const now = Date.now();
      const diff = targetTime - now;

      if (diff <= 0) {
        setIsExpired(true);
        setTimeLeft({ minutes: 0, seconds: 0, totalSeconds: 0 });
        onExpired?.();
        return false; // Signal to clear interval
      }

      const totalSeconds = Math.floor(diff / 1000);
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = totalSeconds % 60;

      setTimeLeft({ minutes, seconds, totalSeconds });
      return true;
    };

    // Initial calculation
    const shouldContinue = calculateTimeLeft();
    if (!shouldContinue) return;

    // Update every second
    const interval = setInterval(() => {
      const shouldContinue = calculateTimeLeft();
      if (!shouldContinue) {
        clearInterval(interval);
      }
    }, 1000);

    // Cleanup on unmount
    return () => clearInterval(interval);
  }, [expiresAt, onExpired]);

  // Determine urgency level for styling
  const urgencyClass = isExpired
    ? 'text-red-500'
    : timeLeft.totalSeconds < 60
      ? 'text-red-500 animate-pulse'
      : timeLeft.totalSeconds < 180
        ? 'text-amber-500'
        : 'text-emerald-400';

  const formatTime = (n: number) => n.toString().padStart(2, '0');

  return (
    <div className={`font-mono text-2xl font-bold ${urgencyClass} ${className ?? ''}`}>
      {isExpired ? (
        <span>EXPIRED</span>
      ) : (
        <span>
          {formatTime(timeLeft.minutes)}:{formatTime(timeLeft.seconds)}
        </span>
      )}
    </div>
  );
}
