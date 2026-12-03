import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { buildIwagranjaFormacionSsoUrl } from "@/lib/formacion-sso";
import { getSchoolCatalog } from "@/lib/school-catalog-repository";
import {
  getSchoolMicroLessonById,
  resolveFormacionAulaPath,
} from "@/lib/school-curriculum";
import { getFarmSubscriptionStatus } from "@/lib/subscription";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login?next=/escuela", req.url));
  }

  const lessonKey =
    req.nextUrl.searchParams.get("lessonKey")?.trim() ||
    req.nextUrl.searchParams.get("lessonId")?.trim() ||
    "";
  const customRedirect = req.nextUrl.searchParams.get("redirect")?.trim() || "";
  const catalog = await getSchoolCatalog();
  const lesson = lessonKey ? getSchoolMicroLessonById(lessonKey, catalog.lessons) : undefined;

  const redirectTo = lesson
    ? resolveFormacionAulaPath(lesson)
    : customRedirect || "/marca/app_iwagranja";

  const sub = await getFarmSubscriptionStatus(user.farmId).catch(() => null);

  const ssoUrl = buildIwagranjaFormacionSsoUrl({
    userId: user.id,
    username: user.username,
    name: user.name,
    planKey: sub?.planKey ?? "free",
    isPaidActive: sub?.isPaidActive ?? false,
    redirectTo,
  });

  return NextResponse.redirect(ssoUrl, {
    status: 302,
    headers: { "Cache-Control": "no-store" },
  });
}
