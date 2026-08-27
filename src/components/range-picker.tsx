import { Button } from "@/components/ui/button";
import { RANGES, type RangeId } from "@/lib/metrics";
import { cn } from "@/lib/utils";

type Props = {
  value: RangeId;
  onChange: (range: RangeId) => void;
};

export function RangePicker({ value, onChange }: Props) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Time range">
      {RANGES.map((range) => (
        <Button
          key={range.id}
          size="sm"
          variant={range.id === value ? "secondary" : "ghost"}
          className={cn("h-7 px-2 text-xs", range.id !== value && "text-muted-foreground")}
          aria-pressed={range.id === value}
          onClick={() => onChange(range.id)}
        >
          {range.label}
        </Button>
      ))}
    </div>
  );
}
