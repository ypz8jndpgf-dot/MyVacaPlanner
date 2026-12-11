import { NextResponse } from "next/server";

/**
 * /demo → the live sample trip: a fully fictional golf weekend living in
 * production data (slug "sample-golf-orlando"), so anyone can open a real
 * trip page — crew, flights, plan, stay, money — without signing up.
 */
export function GET(req: Request) {
  return NextResponse.redirect(new URL("/t/sample-golf-orlando", req.url));
}
