import { OFFLINE_LOGOUT_COOKIE } from "@/lib/offline/origin";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { destroySession, sessionCookieName } from "@/lib/auth";
import { withErrorHandler } from "@/lib/api-handler";

export const dynamic = "force-dynamic";

export const POST = withErrorHandler(async () => {
  await destroySession();
  const cookieStore = await cookies();
  cookieStore.set(sessionCookieName, "", { httpOnly: true, path: "/", maxAge: 0 });
  cookieStore.set(OFFLINE_LOGOUT_COOKIE, "", { sameSite: "lax", path: "/", maxAge: 0 });
  return NextResponse.json({ ok: true });
});
