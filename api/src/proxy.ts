import { NextResponse, type NextRequest } from "next/server";

/** The phone app needs no CORS. Set WEB_ORIGIN only to run the Expo app in a browser during development. */
export function proxy(req: NextRequest) {
  const origin = process.env.WEB_ORIGIN;
  if (!origin || req.headers.get("origin") !== origin) return NextResponse.next();
  const res = req.method === "OPTIONS" ? new NextResponse(null, { status: 204 }) : NextResponse.next();
  res.headers.set("Access-Control-Allow-Origin", origin);
  res.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE");
  res.headers.set("Access-Control-Allow-Headers", "authorization, content-type, x-timezone, range");
  return res;
}
export const config = { matcher: "/api/:path*" };
