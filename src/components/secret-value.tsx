import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const MASK = "••••••••••••";

type Props = {
  value: string;
  label: string;
  className?: string;
};

export function SecretValue({ value, label, className }: Props) {
  const [revealed, setRevealed] = useState(false);

  return (
    <span className={cn("flex items-center gap-1", className)}>
      <span className={cn("truncate font-mono text-sm", !revealed && "select-none tracking-wider")}>
        {revealed ? value : MASK}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-muted-foreground size-6 shrink-0"
        onClick={() => setRevealed((prev) => !prev)}
        aria-label={`${revealed ? "Hide" : "Show"} ${label}`}
        aria-pressed={revealed}
      >
        {revealed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
      </Button>
    </span>
  );
}
