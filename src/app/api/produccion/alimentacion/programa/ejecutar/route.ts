import { NextRequest, NextResponse } from "next/server";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { isDateOnly, todayColombiaIso } from "@/lib/date-validation";
import { runFeedProgramCatchup } from "@/lib/feeding/runProgram";

export const POST = withApiHandler(async (req: NextRequest) => {
  const body = await safeParseJson(req);
  const today = todayColombiaIso();
  const throughDate = body?.throughDate ?? today;
  if (!isDateOnly(throughDate) || throughDate > today) {
    return NextResponse.json({ error: "Indica una fecha válida que no sea futura" }, { status: 400 });
  }
  const result = await runFeedProgramCatchup(throughDate);
  return NextResponse.json(result);
});
