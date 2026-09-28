"use client";

import { useEffect, useState } from "react";

export function usePaged<T>(rows: T[], pageSize = 8) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages);

  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);

  const start = (current - 1) * pageSize;
  return {
    page: current,
    pages,
    slice: rows.slice(start, start + pageSize),
    setPage,
    total: rows.length,
    from: rows.length === 0 ? 0 : start + 1,
    to: Math.min(start + pageSize, rows.length),
  };
}

export function Pager({
  page,
  pages,
  total,
  from,
  to,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  from: number;
  to: number;
  onPage: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-sm text-gray-500">
      <span>
        {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="min-h-9 rounded-lg border border-gray-200 px-3 disabled:opacity-40"
        >
          Previous
        </button>
        <span className="text-gray-700">
          {page} / {pages}
        </span>
        <button
          type="button"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          className="min-h-9 rounded-lg border border-gray-200 px-3 disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}
