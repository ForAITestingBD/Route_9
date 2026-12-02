import { Skeleton } from "@/components/ui/table";

export default function LocaleLoading() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-3 p-4">
      <Skeleton className="h-8 w-52" />
      <Skeleton className="h-4 w-72" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
