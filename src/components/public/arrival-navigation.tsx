"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";

type ArrivalStatus = "checking" | "play" | "skip";

const ArrivalNavigationContext = createContext<ArrivalStatus>("skip");

function getInitialArrivalStatus(): ArrivalStatus {
  const { hash } = window.location;
  if (hash && hash !== "#home") return "skip";

  const [navigation] = performance.getEntriesByType(
    "navigation",
  ) as PerformanceNavigationTiming[];
  return navigation?.type === "back_forward" ? "skip" : "play";
}

export function ArrivalNavigation({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // The shared layout stays mounted during navigation and resets on reload.
  const [status, setStatus] = useState<ArrivalStatus>(
    pathname === "/" ? "checking" : "skip",
  );

  useEffect(() => {
    if (pathname !== "/") {
      setStatus("skip");
    } else if (status === "checking") {
      // Fragments are only available in the browser. Keep the overlay out
      // of the initial HTML so deep links never have to wait for it.
      setStatus(getInitialArrivalStatus());
    }
  }, [pathname, status]);

  return (
    <ArrivalNavigationContext value={status}>
      {children}
    </ArrivalNavigationContext>
  );
}

export function useArrivalStatus() {
  return useContext(ArrivalNavigationContext);
}
