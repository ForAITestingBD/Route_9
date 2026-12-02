import * as React from "react";
import { cn } from "@/lib/utils";

type AlertVariant = "info" | "success" | "warning" | "danger";

const styles: Record<AlertVariant, string> = {
  info: "border-primary/30 bg-primary/5 text-foreground",
  success: "border-success/30 bg-success/10 text-foreground",
  warning: "border-warning/30 bg-warning/10 text-foreground",
  danger: "border-danger/30 bg-danger/10 text-foreground",
};

export function Alert({
  className,
  variant = "info",
  title,
  children,
}: {
  className?: string;
  variant?: AlertVariant;
  title?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div role="status" className={cn("rounded-lg border p-3 text-sm", styles[variant], className)}>
      {title ? <p className="font-semibold">{title}</p> : null}
      {children ? <div className={cn(title && "mt-1", "text-muted-foreground")}>{children}</div> : null}
    </div>
  );
}
