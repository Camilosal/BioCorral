import { NextResponse, type NextRequest } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { getSchoolLessonDetail } from "@/lib/school-lesson-detail";

export const GET = withApiHandler(async (request: NextRequest) => {
  const { searchParams } = request.nextUrl;
  const routeId = searchParams.get("ruta") ?? "";
  const lessonId = searchParams.get("leccion") ?? "";
  if (!routeId || routeId.length > 100 || !lessonId || lessonId.length > 100) {
    return NextResponse.json({ error: "Indica la ruta y la microlección." }, { status: 400 });
  }

  const detail = await getSchoolLessonDetail(routeId, lessonId);
  if (!detail) return NextResponse.json({ error: "No encontramos esta microlección." }, { status: 404 });
  return NextResponse.json(detail);
});
