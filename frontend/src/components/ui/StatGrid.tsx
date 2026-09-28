import type { LucideIcon } from "lucide-react";
import { IconWell } from "@/components/ui/AppIcon";

export function StatGrid({
  items,
}: {
  items: { label: string; value: number; icon: LucideIcon }[];
}) {
  return (
    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-gray-500">{item.label}</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{item.value}</p>
            </div>
            <IconWell icon={item.icon} />
          </div>
        </div>
      ))}
    </div>
  );
}
