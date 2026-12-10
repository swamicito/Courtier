"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function SidebarNav({ items }: { items: Array<[string, string]> }) {
  const pathname = usePathname();
  return (
    <nav>
      {items.map(([label, href]) => {
        const active = pathname === href || (href.split("/").length > 3 && pathname.startsWith(href));
        return <Link key={href} href={href} className={active ? "active" : ""}>{label}</Link>;
      })}
    </nav>
  );
}
