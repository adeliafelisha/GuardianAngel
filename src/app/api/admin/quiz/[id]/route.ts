import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { AdminAccessError, requireAdminApi } from "@/lib/admin/authorization";
import prisma from "@/lib/prisma";

type Context = { params: Promise<{ id: string }> };

// use error admin status
function handleError(error: unknown) {
  if (error instanceof AdminAccessError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  }
  console.error("Admin quiz error:", error);
  return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
}

function refreshAdmin() {
  revalidatePath("/admin/quiz");
  revalidatePath("/admin");
}

// GET soal berdasarkan id
export async function GET(request: Request, context: Context) {
  try {
    await requireAdminApi(request);
    const { id } = await context.params;
    const question = await prisma.quizQuestion.findFirst({
      where: { id, deletedAt: null },
    });
    if (!question) {
      return NextResponse.json(
        { error: "Soal tidak ditemukan" },
        { status: 404 },
      );
    }
    return NextResponse.json({ data: question });
  } catch (error) {
    return handleError(error);
  }
}

// soft delete
export async function DELETE(request: Request, context: Context) {
  try {
    await requireAdminApi(request);
    const { id } = await context.params;
    const result = await prisma.quizQuestion.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (result.count === 0) {
      return NextResponse.json(
        { error: "Soal tidak ditemukan" },
        { status: 404 },
      );
    }
    refreshAdmin();
    return NextResponse.json({ message: "Soal berhasil dihapus" });
  } catch (error) {
    return handleError(error);
  }
}

// restore
export async function PATCH(request: Request, context: Context) {
  try {
    await requireAdminApi(request);
    const { id } = await context.params;
    const result = await prisma.quizQuestion.updateMany({
      where: { id, deletedAt: { not: null } },
      data: { deletedAt: null },
    });
    if (result.count === 0) {
      const existing = await prisma.quizQuestion.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) {
        return NextResponse.json(
          { error: "Soal tidak ditemukan" },
          { status: 404 },
        );
      }
      return NextResponse.json(
        { error: "Soal belum dihapus atau sudah dipulihkan" },
        { status: 409 },
      );
    }
    refreshAdmin();
    return NextResponse.json({ message: "Soal berhasil dipulihkan" });
  } catch (error) {
    return handleError(error);
  }
}
