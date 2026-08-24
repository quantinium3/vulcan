import { createFileRoute } from "@tanstack/react-router";
import { AddServerForm } from "@/components/add-server-form";

export const Route = createFileRoute("/server/new")({
  component: NewServer,
});

function NewServer() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-lg font-medium">Add server</h1>
      <AddServerForm />
    </div>
  );
}
