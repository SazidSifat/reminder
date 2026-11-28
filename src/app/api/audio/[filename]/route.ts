import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import { deleteStoredAudioFile, readAudioBuffer } from "@/lib/audio-storage";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    await requireAdmin();
    const { filename } = await context.params;
    const loaded = await readAudioBuffer(filename).catch(() => null);
    if (!loaded) {
      return NextResponse.json({ ok: false, error: "Audio file not found" }, { status: 404 });
    }

    const { buffer, mimeType, sizeBytes } = loaded;
    const range = req.headers.get("range");

    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      const start = match ? Number(match[1]) : 0;
      const end = match && match[2] ? Math.min(Number(match[2]), sizeBytes - 1) : sizeBytes - 1;
      const slice = buffer.subarray(start, end + 1);
      return new NextResponse(new Uint8Array(slice), {
        status: 206,
        headers: {
          "Content-Type": mimeType,
          "Content-Range": `bytes ${start}-${end}/${sizeBytes}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(slice.byteLength),
        },
      });
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Length": String(sizeBytes),
        "Accept-Ranges": "bytes",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    await requireAdmin();
    const { filename } = await context.params;
    await deleteStoredAudioFile(filename);
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
