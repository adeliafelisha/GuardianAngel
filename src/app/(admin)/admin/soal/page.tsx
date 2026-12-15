"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

// Bentuk 1 soal dari GET /api/admin/quiz
type Soal = {
  id: string;
  scenario: string;
  category: string;
  ageSegment: string;
  isActive: boolean;
};

export default function DaftarSoalPage() {
  // 1. Ambil data dari API
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-soal"], // (key dipakai juga oleh halaman detail)
    queryFn: async ({ signal }): Promise<Soal[]> => {
      const res = await fetch("/api/admin/quiz", { cache: "no-store", signal });
      if (!res.ok) throw new Error("Gagal memuat soal");
      const json = await res.json();
      return json.data ?? [];
    },
  });

  // 2. LOADING
  if (isLoading) {
    return (
      <p role="status" className="px-4 py-6 sm:px-7">
        Memuat daftar soal...
      </p>
    );
  }

  // 3. ERROR
  if (isError) {
    return (
      <div role="alert" className="px-4 py-6 sm:px-7">
        <p className="text-tt-attention-text">Gagal memuat daftar soal.</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-2 cursor-pointer rounded-xl border px-4 py-2 hover:bg-tt-gray-50"
        >
          Coba lagi
        </button>
      </div>
    );
  }

  // 4. EMPTY
  if (!data || data.length === 0) {
    return <p className="px-4 py-6 sm:px-7">Belum ada soal BraveChoice.</p>;
  }

  // 5. DAFTAR: setiap item punya tombol ke halaman detail
  return (
    <main className="space-y-4 px-4 py-6 sm:px-7">
      <h1 className="text-2xl font-bold text-tt-gray-900">Daftar Soal</h1>

      <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {data.map((soal) => (
          <li key={soal.id} className="rounded-xl border bg-white p-4">
            <p className="text-sm text-tt-gray-600">
              {soal.category} · {soal.ageSegment} ·{" "}
              {soal.isActive ? "Aktif" : "Nonaktif"}
            </p>
            <p className="mt-1 line-clamp-2">{soal.scenario}</p>
            <Link
              href={`/admin/soal/${soal.id}`}
              className="mt-3 inline-block rounded-xl bg-tt-primary-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-tt-primary-900"
            >
              Lihat detail
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
