"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface AdminNavLinksProps {
  links: { href: string; label: string }[];
  ariaLabel: string;
}

export function AdminNavLinks({ links, ariaLabel }: AdminNavLinksProps) {
  const pathname = usePathname();

  return (
    <nav
      aria-label={ariaLabel}
      className="flex items-center gap-1 overflow-x-auto pb-1 [scrollbar-width:none]"
    >
      {links.map((link) => {
        const active =
          pathname === link.href || pathname.startsWith(`${link.href}/`);

        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`min-tap inline-flex shrink-0 items-center rounded-[var(--radius-control)] px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
              active
                ? "bg-surface text-primary shadow-sm"
                : "text-white/80 hover:bg-white/10 hover:text-white"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
