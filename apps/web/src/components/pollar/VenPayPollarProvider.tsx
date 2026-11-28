"use client";

import "@pollar/react/styles.css";
import { PollarProvider, WalletButton, usePollar } from "@pollar/react";
import * as React from "react";
import { createContext, useContext } from "react";

export function SafePollarWalletButton() {
  const { configured, ready } = useVenPayPollarConfig();
  if (!configured || !ready) return null;
  return <WalletButton />;
}

export interface VenPayPollarConfig {
  configured: boolean;
  ready: boolean;
  env: string;
}

type PollarContextShape = ReturnType<typeof usePollar>;

const VenPayPollarConfigContext = createContext<VenPayPollarConfig>({
  configured: false,
  ready: false,
  env: "sandbox",
});

const VenPayPollarValueContext = createContext<PollarContextShape | null>(null);

function PollarContextBridge({ children }: { children: React.ReactNode }) {
  const pollar = usePollar();
  return (
    <VenPayPollarValueContext.Provider value={pollar}>
      {children}
    </VenPayPollarValueContext.Provider>
  );
}

export function useVenPayPollarConfig(): VenPayPollarConfig {
  return useContext(VenPayPollarConfigContext);
}

export function useSafePollar(): PollarContextShape | null {
  return useContext(VenPayPollarValueContext);
}

export function VenPayPollarProvider({ children }: { children: React.ReactNode }) {
  const apiKey = (process.env.NEXT_PUBLIC_POLLAR_API_KEY ?? "").trim();
  const env = (process.env.NEXT_PUBLIC_POLLAR_ENV ?? "sandbox").trim() || "sandbox";
  const configured = apiKey.length > 0;
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const configValue = React.useMemo<VenPayPollarConfig>(
    () => ({ configured, ready: mounted && configured, env }),
    [configured, mounted, env]
  );

  if (!configured || !mounted) {
    return (
      <VenPayPollarConfigContext.Provider value={configValue}>
        <VenPayPollarValueContext.Provider value={null}>
          {children}
        </VenPayPollarValueContext.Provider>
      </VenPayPollarConfigContext.Provider>
    );
  }

  return (
    <VenPayPollarConfigContext.Provider value={configValue}>
      <PollarProvider client={{ apiKey }}>
        <PollarContextBridge>{children}</PollarContextBridge>
      </PollarProvider>
    </VenPayPollarConfigContext.Provider>
  );
}
