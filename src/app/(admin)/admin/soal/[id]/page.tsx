"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { deleteQuizQuestionAction } from "@/lib/admin/quiz-action";

type Soal = {
  id: string;
  scenario: string;
  category: string;
  ageSegment: string;
  optionA: string;
  optionB: string;
  correctOption: string;
  isActive: boolean;
};

export default function DetailSoalPage() {
  const { id } = useParams<{ id: string }>(); // id ambil dari URL /admin/soal/[id]
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showConfirm, setShowConfirm] = useState(false); // modal konfirmasi hapus

  // 1. Ambil data
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-soal"], // (key sama dengan halaman daftar -> langsung dari cache)
    queryFn: async ({ signal }): Promise<Soal[]> => {
      const res = await fetch("/api/admin/quiz", { cache: "no-store", signal });
      if (!res.ok) throw new Error("Gagal memuat soal");
      const json = await res.json();
      return json.data ?? [];
    },
  });

  // 2. Hapus: memanggil server action yang sudah ada
  const hapus = useMutation({
    mutationFn: async () => {
      const result = await deleteQuizQuestionAction(id);
      if (!result.success) throw new Error(result.error);
      return result;
    },
    onSuccess: () => {
      setShowConfirm(false);
      toast.success("Soal berhasil dihapus.");
      queryClient.invalidateQueries({ queryKey: ["admin-soal"] });
      queryClient.invalidateQueries({ queryKey: ["admin-quiz"] });
      router.push("/admin/soal"); // kembali ke daftar
    },
    onError: (error) => {
      setShowConfirm(false);
      toast.error(error.message);
    },
  });

  // 3. Modal bisa ditutup dengan tombol Escape (kecuali saat sedang menghapus)
  useEffect(() => {
    if (!showConfirm) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !hapus.isPending) setShowConfirm(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showConfirm, hapus.isPending]);

  if (isLoading) {
    return (
      <p role="status" className="px-4 py-6 sm:px-7">
        Memuat detail soal...
      </p>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="px-4 py-6 sm:px-7">
        <p className="text-tt-attention-text">Gagal memuat detail soal.</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-2 cursor-pointer underline"
        >
          Coba lagi
        </button>
      </div>
    );
  }

  const soal = data?.find((item) => item.id === id);

  // id tidak ada / sudah dihapus
  if (!soal) {
    return (
      <div className="px-4 py-6 sm:px-7">
        <p>Soal tidak ditemukan.</p>
        <Link href="/admin/soal" className="underline">
          Kembali ke daftar
        </Link>
      </div>
    );
  }

  return (
    <main className="max-w-3xl space-y-4 px-4 py-6 sm:px-7">
      <Link href="/admin/soal" className="text-sm underline">
        ‹ Kembali ke daftar
      </Link>

      <h1 className="text-2xl font-bold text-tt-gray-900">Detail Soal</h1>

      <div className="space-y-2 rounded-xl border bg-white p-4">
        <p className="text-sm text-tt-gray-600">
          {soal.category} · {soal.ageSegment} ·{" "}
          {soal.isActive ? "Aktif" : "Nonaktif"}
        </p>
        <p>{soal.scenario}</p>
        <p>
          <strong>A.</strong> {soal.optionA}
        </p>
        <p>
          <strong>B.</strong> {soal.optionB}
        </p>
        <p className="text-sm">Jawaban aman: {soal.correctOption}</p>
      </div>

      <button
        type="button"
        onClick={() => setShowConfirm(true)}
        className="cursor-pointer rounded-xl border border-tt-attention-border bg-tt-attention-bg px-4 py-2 font-semibold text-tt-attention-text transition-colors hover:bg-tt-attention-border"
      >
        Hapus soal
      </button>

      {/* 4. MODAL KONFIRMASI HAPUS */}
      {showConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => !hapus.isPending && setShowConfirm(false)} // klik luar = batal
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="judul-hapus"
            className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()} // klik di dalam kotak tidak menutup
          >
            <h2 id="judul-hapus" className="text-lg font-bold">
              Hapus soal ini?
            </h2>
            <p className="text-sm text-tt-gray-600">
              Soal yang dihapus tidak bisa dikembalikan.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setShowConfirm(false)}
                disabled={hapus.isPending}
                className="cursor-pointer rounded-xl border px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => hapus.mutate()}
                disabled={hapus.isPending}
                className="cursor-pointer rounded-xl bg-tt-attention-text px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {hapus.isPending ? "Menghapus..." : "Ya, hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
