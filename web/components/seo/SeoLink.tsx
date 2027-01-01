import NextLink from "next/link";
import type { ComponentProps } from "react";
import VisitLink from "@/components/VisitLink";

export default function SeoLink({ href, ...props }: ComponentProps<typeof NextLink>) {
  if (typeof href === "string" && href.startsWith("/visit")) return <VisitLink {...props} href={href} />;
  return <NextLink {...props} href={href} />;
}
