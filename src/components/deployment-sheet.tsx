import { DeploymentForm } from "@/components/deployment-form";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { DeploymentInput } from "@/lib/deployment-schema";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (input: DeploymentInput, id: string | null) => Promise<void>;
};

export function DeploymentSheet({ open, onOpenChange, onSave }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>New deployment</SheetTitle>
          <SheetDescription>
            A deployment pairs a git repository with a builder. Vulcan builds it on this
            machine and pushes the image to the server's registry.
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {open && (
            <DeploymentForm
              deployment={null}
              onSave={onSave}
              onDone={() => onOpenChange(false)}
              onCancel={() => onOpenChange(false)}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
