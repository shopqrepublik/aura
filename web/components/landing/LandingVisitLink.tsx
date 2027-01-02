"use client";

import Link from "next/link";
import { useVisitHref } from "@/components/VisitLink";
import type { MouseEvent, ReactNode } from "react";

// begin_visit is emitted by MarketingRuntime from data-ga-begin-visit.
export default function LandingVisitLink({
  className,
  href,
  sourceSurface,
  children,
}: {
  className: string;
  href: string;
  sourceSurface: "landing_header" | "landing_hero" | "landing_footer" | "direct";
  children: ReactNode;
}) {
  const visitHref = useVisitHref(href);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const target = event.currentTarget.href;
    const before = window.location.href;
    window.setTimeout(() => {
      if (window.location.href === before) window.location.assign(target);
    }, 700);
  };

  return (
    <Link className={className} href={visitHref} data-ga-begin-visit={sourceSurface} onClick={handleClick}>
      {children}
    </Link>
  );
}
