'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * Navigation Component
 * 
 * Top navigation bar with links to Products and Reservations pages.
 * Active link is highlighted with a gradient underline.
 */

const navLinks = [
  { href: '/', label: 'Products', icon: '📦' },
  { href: '/reservations', label: 'Reservations', icon: '📋' },
];

export function Navigation() {
  const pathname = usePathname();

  return (
    <nav className="sticky top-0 z-50 border-b border-white/10 bg-zinc-950/80 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center font-bold text-sm text-white shadow-lg shadow-purple-500/20 group-hover:shadow-purple-500/40 transition-shadow">
              A
            </div>
            <span className="font-bold text-lg text-white">
              Allo<span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-blue-400">Inventory</span>
            </span>
          </Link>

          {/* Nav Links */}
          <div className="flex items-center gap-1">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`relative px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? 'text-white bg-white/10'
                      : 'text-zinc-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span>{link.icon}</span>
                    {link.label}
                  </span>
                  {isActive && (
                    <span className="absolute inset-x-4 -bottom-[1px] h-px bg-gradient-to-r from-purple-500 to-blue-500" />
                  )}
                </Link>
              );
            })}
          </div>

          {/* Status indicator */}
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            System Online
          </div>
        </div>
      </div>
    </nav>
  );
}
