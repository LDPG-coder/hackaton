import { NextResponse } from "next/server";
import { getVenPayGatewayRuntime } from "@/lib/x402/gateway-runtime";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export async function POST(
  request: Request,
  context: { params: { slug: string } }
) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: "INVALID_JSON",
        message: "Request body must be valid JSON.",
      },
      { status: 400 }
    );
  }

  const runtime = getVenPayGatewayRuntime();
  const result = await runtime.pipeline.handle({
    slug: context.params.slug,
    body,
    paymentHeaderRaw: request.headers.get("x-payment"),
    harnessRaw: request.headers.get("x-venpay-harness"),
  });

  return NextResponse.json(result.body, {
    status: result.status,
    headers: result.headers,
  });
}
