"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/table";

export const TripMap = dynamic(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => <Skeleton className="h-80 w-full rounded-xl" />,
});
