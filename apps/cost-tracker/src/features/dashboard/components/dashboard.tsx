import { DataView } from "@/features/dashboard/components/data-view";
import { Header } from "@/features/dashboard/components/header";
import { readDashboard } from "@/features/dashboard/dashboard-data.server";

const MAIN_CLASS = "mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8";

/**
 * The Dashboard route's content. It reads on the server, inside the page's
 * Suspense boundary, so the figures and the panels share one loading phase.
 */
export async function Dashboard() {
  const data = await readDashboard();

  return (
    <main data-testid="spa-dashboard" className={MAIN_CLASS}>
      <Header />
      <DataView data={data} />
    </main>
  );
}
