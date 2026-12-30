export interface CocoStartupSession {
  inWebView: boolean;
  address: string | null;
  chainId: number;
  userName: string | null;
  phoneVerified: boolean;
}

export interface CocoStartupAlerts {
  supported: boolean;
  enabled: boolean;
  pushPermission: string;
  nextRunAt: string | null;
}

export const DEFAULT_COCO_ALERTS: CocoStartupAlerts = {
  supported: false,
  enabled: false,
  pushPermission: "unknown",
  nextRunAt: null,
};

export function shouldShowPreviewDemo(inCocoWebView: boolean): boolean {
  return !inCocoWebView;
}

/**
 * Loads Coco session and spend-alert state independently.
 * Alert failures must never hide a valid Coco Wallet session or saved receipts.
 */
export async function loadCocoStartupState<
  S extends CocoStartupSession,
  A extends CocoStartupAlerts,
>(options: {
  inCocoWebView: boolean;
  loadSession: () => Promise<S>;
  loadAlerts: () => Promise<A>;
  fallbackSession: S;
  fallbackAlerts?: A;
}): Promise<{
  session: S;
  alerts: A;
  sessionError: string | null;
}> {
  const fallbackAlerts = (options.fallbackAlerts ?? DEFAULT_COCO_ALERTS) as A;

  if (!options.inCocoWebView) {
    return {
      session: { ...options.fallbackSession, inWebView: false },
      alerts: fallbackAlerts,
      sessionError: null,
    };
  }

  let session: S = { ...options.fallbackSession, inWebView: true };
  try {
    session = await options.loadSession();
    session = { ...session, inWebView: true };
  } catch (err) {
    return {
      session,
      alerts: fallbackAlerts,
      sessionError:
        err instanceof Error && err.message
          ? err.message
          : "No pudimos leer tu sesión de Coco Wallet.",
    };
  }

  let alerts = fallbackAlerts;
  try {
    alerts = await options.loadAlerts();
  } catch {
    alerts = fallbackAlerts;
  }

  return { session, alerts, sessionError: null };
}
