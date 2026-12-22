import { ApiError } from "@/lib/server/errors";
import { handleRouteError, ok } from "@/lib/server/http";
import { repository } from "@/lib/server/db";
import { publicWorkstation } from "@/lib/server/public-dto";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ qr_token: string }> },
) {
  try {
    const { qr_token: rawToken } = await context.params;
    let token = rawToken;
    try {
      token = decodeURIComponent(rawToken);
    } catch {
      token = rawToken;
    }
    if (!token || token.length > 128) {
      throw new ApiError(404, "QR_NOT_FOUND", "QR-код не распознан.");
    }
    const found = await repository.findWorkstationByQrToken(token);
    if (!found) {
      throw new ApiError(404, "QR_NOT_FOUND", "QR-код не распознан.");
    }
    return ok(
      {
        ...found,
        workstation: publicWorkstation(found.workstation),
      },
      200,
      { "Cache-Control": "no-store" },
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
