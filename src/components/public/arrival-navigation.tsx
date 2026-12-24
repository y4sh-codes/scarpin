"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";

const ArrivalNavigationContext = createContext(false);

export function ArrivalNavigation({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // The shared layout stays mounted during navigation and resets on reload.
  const [playArrival, setPlayArrival] = useState(pathname === "/");

  useEffect(() => {
    if (pathname !== "/") setPlayArrival(false);
  }, [pathname]);

  return (
    <ArrivalNavigationContext value={playArrival}>
      {children}
    </ArrivalNavigationContext>
  );
}

export function usePlayArrival() {
  return useContext(ArrivalNavigationContext);
}
