'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export type TabItem = { href: string; label: string; icon: string };

export default function TabBar({ items }: { items: TabItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="tabbar" aria-label="导航">
      {items.map((item) => {
        const isRoot = item.href === '/kid' || item.href === '/parent';
        const active = isRoot ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link key={item.href} href={item.href} className={`tabitem ${active ? 'active' : ''}`}>
            <span className="text-[22px] leading-none">{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
