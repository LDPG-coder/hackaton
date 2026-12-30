"use client";

import { CheckCircle2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { VenPayLogo } from "@/components/VenPayLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  calculateVesEquivalent,
  formatVes,
  type VesRateQuote,
} from "@/lib/ves-rate";

const PRESET_AMOUNTS = [1, 3, 5] as const;
type DemoStep = "amount" | "quote" | "confirm" | "receipt";

const STEP_LABELS: Record<DemoStep, string> = {
  amount: "1. Elige el monto",
  quote: "2. Revisa el equivalente",
  confirm: "3. Confirma",
  receipt: "4. Recibo",
};

export function CocoPreviewDemo() {
  const [step, setStep] = useState<DemoStep>("amount");
  const [selectedUsd, setSelectedUsd] = useState<number>(3);
  const [vesRate, setVesRate] = useState<{
    status: "loading" | "ready" | "error";
    quote: VesRateQuote | null;
  }>({ status: "loading", quote: null });

  const loadVesRate = useCallback(async (signal?: { cancelled: boolean }) => {
    setVesRate((prev) => ({ status: "loading", quote: prev.quote }));
    try {
      const res = await fetch("/api/ves-rate", {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        if (!signal?.cancelled) setVesRate({ status: "error", quote: null });
        return;
      }
      const json = (await res.json()) as {
        ok?: boolean;
        rate?: unknown;
        source?: unknown;
        updatedAt?: unknown;
      };
      if (
        json.ok &&
        typeof json.rate === "number" &&
        Number.isFinite(json.rate) &&
        json.rate > 0
      ) {
        if (!signal?.cancelled) {
          setVesRate({
            status: "ready",
            quote: {
              rate: json.rate,
              source: typeof json.source === "string" ? json.source : "BCV",
              updatedAt:
                typeof json.updatedAt === "string"
                  ? json.updatedAt
                  : new Date().toISOString(),
            },
          });
        }
        return;
      }
      if (!signal?.cancelled) setVesRate({ status: "error", quote: null });
    } catch {
      if (!signal?.cancelled) setVesRate({ status: "error", quote: null });
    }
  }, []);

  useEffect(() => {
    const token = { cancelled: false };
    void loadVesRate(token);
    return () => {
      token.cancelled = true;
    };
  }, [loadVesRate]);

  const estimatedBs = useMemo(() => {
    if (!vesRate.quote) return null;
    return calculateVesEquivalent(selectedUsd, vesRate.quote.rate);
  }, [selectedUsd, vesRate.quote]);

  const estimatedBsFormatted = estimatedBs !== null ? formatVes(estimatedBs) : null;

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-[#00AF71] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#181818]"
      >
        Ir al contenido principal
      </a>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-4 md:my-6 md:rounded-[28px] md:border md:border-[#2E2E2E] md:bg-[#1E1E1E] md:p-5 md:shadow-2xl"
      >
        <header className="flex items-center justify-between gap-2 py-1">
          <div className="flex items-center gap-2.5">
            <VenPayLogo className="h-8 w-8 shrink-0" />
            <h1 className="text-base font-bold tracking-tight text-[#F5F5F5]">
              Ven&amp;Pay
            </h1>
          </div>
          <Badge variant="secondary">Demostración</Badge>
        </header>

        <Card>
          <CardContent className="flex flex-col gap-3 pt-4">
            <p className="text-sm leading-relaxed text-[#F5F5F5]">
              Esta es una demostración. No se mueve dinero ni se firma ningún
              pago.
            </p>
            <p className="text-sm leading-relaxed text-[#A3A3A3]">
              Así recargarías saldo desde Venezuela: eliges un monto, ves el
              equivalente en bolívares a la tasa BCV y confirmas. Para pagar de
              verdad, abre Ven&amp;Pay dentro de Coco Wallet.
            </p>
          </CardContent>
        </Card>

        <ol className="grid grid-cols-2 gap-2" aria-label="Pasos de la demostración">
          {(Object.keys(STEP_LABELS) as DemoStep[]).map((key) => {
            const active = step === key;
            const done =
              (key === "amount" && step !== "amount") ||
              (key === "quote" && (step === "confirm" || step === "receipt")) ||
              (key === "confirm" && step === "receipt");
            return (
              <li
                key={key}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  active
                    ? "border-[#00AF71] bg-[#00AF71]/15 text-[#F5F5F5]"
                    : done
                      ? "border-[#00AF71]/40 bg-[#181818] text-[#00AF71]"
                      : "border-[#333333] bg-[#181818] text-[#A3A3A3]"
                }`}
              >
                {STEP_LABELS[key]}
              </li>
            );
          })}
        </ol>

        <Card>
          <CardContent className="flex flex-col gap-4 pt-4">
            {step === "amount" ? (
              <>
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  Elige cuánto quieres recargar
                </h2>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="Monto de ejemplo">
                  {PRESET_AMOUNTS.map((usd) => {
                    const active = selectedUsd === usd;
                    return (
                      <button
                        key={usd}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedUsd(usd)}
                        className={`flex min-h-[60px] flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition ${
                          active
                            ? "border-[#00AF71] bg-[#00AF71]/15 text-[#F5F5F5]"
                            : "border-[#333333] bg-[#181818] text-[#A3A3A3]"
                        }`}
                      >
                        <span className="text-lg font-bold tabular-nums text-[#F5F5F5]">
                          ${usd}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <Button type="button" size="lg" className="w-full" onClick={() => setStep("quote")}>
                  Ver equivalente en bolívares
                </Button>
              </>
            ) : null}

            {step === "quote" ? (
              <>
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  Equivalente a la tasa oficial
                </h2>
                <p className="text-3xl font-bold tabular-nums text-[#F5F5F5]">
                  ${selectedUsd.toFixed(2)}
                </p>
                {vesRate.status === "ready" && estimatedBsFormatted && vesRate.quote ? (
                  <p className="text-sm tabular-nums text-[#A3A3A3]">
                    ≈ Bs. {estimatedBsFormatted} · Tasa BCV (Bs.{" "}
                    {formatVes(vesRate.quote.rate)} por dólar)
                  </p>
                ) : vesRate.status === "loading" ? (
                  <p className="text-sm text-[#A3A3A3]">Consultando la tasa BCV...</p>
                ) : (
                  <p className="text-sm text-[#A3A3A3]">
                    No pudimos consultar la tasa ahora. En Coco Wallet el monto
                    en bolívares se confirma al pagar.
                  </p>
                )}
                <div className="flex flex-col gap-2">
                  <Button type="button" size="lg" className="w-full" onClick={() => setStep("confirm")}>
                    Continuar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => setStep("amount")}
                  >
                    Cambiar monto
                  </Button>
                </div>
              </>
            ) : null}

            {step === "confirm" ? (
              <>
                <h2 className="text-sm font-semibold text-[#F5F5F5]">
                  Confirma la recarga de ejemplo
                </h2>
                <dl className="flex flex-col gap-2 rounded-xl border border-[#333333] bg-[#181818] p-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-[#A3A3A3]">Monto</dt>
                    <dd className="font-semibold tabular-nums text-[#F5F5F5]">
                      ${selectedUsd.toFixed(2)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-[#A3A3A3]">En bolívares</dt>
                    <dd className="font-semibold tabular-nums text-[#F5F5F5]">
                      {estimatedBsFormatted ? `Bs. ${estimatedBsFormatted}` : "Según tasa BCV"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-[#A3A3A3]">Pago</dt>
                    <dd className="font-semibold text-[#F5F5F5]">Simulado</dd>
                  </div>
                </dl>
                <p className="text-xs leading-relaxed text-[#A3A3A3]">
                  En Coco Wallet aquí confirmarías USDC o Pago Móvil. En esta
                  demostración no se envía ninguna transacción.
                </p>
                <div className="flex flex-col gap-2">
                  <Button type="button" size="lg" className="w-full" onClick={() => setStep("receipt")}>
                    Confirmar demostración
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => setStep("quote")}
                  >
                    Volver
                  </Button>
                </div>
              </>
            ) : null}

            {step === "receipt" ? (
              <>
                <div className="flex items-center gap-2 text-[#00AF71]">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  <h2 className="text-sm font-semibold">Recibo de demostración</h2>
                </div>
                <p className="text-sm leading-relaxed text-[#A3A3A3]">
                  Recarga de ejemplo por ${selectedUsd.toFixed(2)}
                  {estimatedBsFormatted ? ` (≈ Bs. ${estimatedBsFormatted})` : ""}.
                  No se acreditó saldo real.
                </p>
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  onClick={() => {
                    setSelectedUsd(3);
                    setStep("amount");
                  }}
                >
                  Repetir demostración
                </Button>
              </>
            ) : null}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
