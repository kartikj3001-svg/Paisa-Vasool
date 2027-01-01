import { connection } from "next/server";
import { Suspense } from "react";
import { GroupView } from "@/components/GroupView";
import { getGroup } from "@/lib/data";

async function GroupLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const group = await getGroup(id);
  return <GroupView group={group} />;
}

export default function GroupPage({ params }: PageProps<"/groups/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="px-4 py-10 text-sm text-[#666358] md:px-10">
          Loading group...
        </div>
      }
    >
      <GroupLoader params={params} />
    </Suspense>
  );
}
