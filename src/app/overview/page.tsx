import { PageHeader } from "@/components/Ui";
import { OverviewBoard } from "@/components/OverviewBoard";
import { loadOverview } from "@/lib/overview";
import Link from "next/link";

export default async function OverviewPage() {
  const data = await loadOverview();
  return (
    <>
      <PageHeader
        title="Program overview"
        subtitle="A picture of the compliance program from ingested records. Click through any number to the queue, duty engine, or masters underneath."
        actions={
          <>
            <Link href="/exceptions?status=open" className="btn">
              Open queue
            </Link>
            <Link href="/kpis?dept=board" className="btn btn-ghost">
              KPI board
            </Link>
          </>
        }
      />
      <OverviewBoard data={data} />
    </>
  );
}
