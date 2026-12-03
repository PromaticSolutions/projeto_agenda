"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";

export function DateNav({
  date,
  prevDate,
  nextDate,
  todayDate,
}: {
  date: string;
  prevDate: string;
  nextDate: string;
  todayDate: string;
}) {
  const router = useRouter();

  return (
    <div className="flex items-center gap-1.5">
      <Button variant="outline" size="icon-sm" onClick={() => router.push(`/app?date=${prevDate}`)}>
        <ChevronLeft className="size-4" />
      </Button>
      <DatePicker
        value={date}
        onChange={(next) => router.push(`/app?date=${next}`)}
        className="w-52"
        align="center"
      />
      <Button variant="outline" size="icon-sm" onClick={() => router.push(`/app?date=${nextDate}`)}>
        <ChevronRight className="size-4" />
      </Button>
      {date !== todayDate && (
        <Button variant="outline" size="sm" onClick={() => router.push("/app")}>
          Hoje
        </Button>
      )}
    </div>
  );
}
