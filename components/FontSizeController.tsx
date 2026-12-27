"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { parseFontSize } from "@/lib/app-settings";

export const FONT_SIZE_EVENT = "acti:font-size";

function applyFontSize(value: unknown) {
  const fontSize = parseFontSize(value);
  if (fontSize) document.documentElement.dataset.fontSize = fontSize;
}

export default function FontSizeController() {
  const pathname = usePathname();

  useEffect(() => {
    // The synthetic overview must not read even optional Google settings.
    if (pathname.startsWith("/demo")) return;
    let active = true;
    fetch("/api/public/settings/font-size", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (active && data?.fontSize) applyFontSize(data.fontSize);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    const listener = (event: Event) => {
      applyFontSize((event as CustomEvent<{ fontSize?: string }>).detail?.fontSize);
    };
    window.addEventListener(FONT_SIZE_EVENT, listener);
    return () => window.removeEventListener(FONT_SIZE_EVENT, listener);
  }, []);

  return null;
}
