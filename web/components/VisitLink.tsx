"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ComponentProps } from "react";
import { visitHref } from "@/lib/attribution";

const subscribe = () => () => undefined;

// The acquisition of this page load never changes after it is captured, so the
// server (and crawlers) see the plain link and the browser the attributed one.
export function useVisitHref(href: string) {
  return useSyncExternalStore(subscribe, () => visitHref(href), () => href);
}

// The shared header button does not say which guide or artwork it was used on.
function withLanding(href: string, pathname: string) {
  const page = /^\/[^/]+\/(museum|artwork)s\/([^/]+)\/?$/.exec(pathname);
  return !page || href.includes("landing=") ? href : `${href}&landing=${encodeURIComponent(`${page[1]}:${page[2]}`)}`;
}

export default function VisitLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const pathname = usePathname();
  return <Link {...props} href={useVisitHref(withLanding(href, pathname))} prefetch={false} />;
}
