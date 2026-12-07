import { DataView } from "@/features/dashboard/components/data-view";
import { Header } from "@/features/dashboard/components/header";

export default async function OverviewPage() {
  return (
    <main
      data-testid="spa-dashboard"
      className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8"
    >
      <Header />
      <DataView />
    </main>
  );
}
