import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { Chunk } from "@/types";

type Props = {
  chunks: Chunk[];
  placeholder: string;
  short?: boolean;
};

export function LogView({ chunks, placeholder, short }: Props) {
  const ref = useRef<HTMLPreElement>(null);
  const pinned = useRef(true);

  useEffect(() => {
    const el = ref.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [chunks]);

  function onScroll() {
    const el = ref.current;
    if (!el) return;
    pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  }

  return (
    <pre
      ref={ref}
      onScroll={onScroll}
      className={cn(
        "bg-muted/50 overflow-y-auto rounded-md border p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap",
        short ? "max-h-64" : "max-h-[28rem] min-h-40",
      )}
    >
      {chunks.length === 0 && <span className="text-muted-foreground">{placeholder}</span>}
      {chunks.map((chunk, i) => (
        <span key={i} className={chunk.stream === "err" ? "text-destructive" : undefined}>
          {chunk.text}
        </span>
      ))}
    </pre>
  );
}
