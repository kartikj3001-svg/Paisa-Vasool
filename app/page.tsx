import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getGroups } from "@/lib/data";

async function HomeContent() {
  await connection();
  const groups = await getGroups();

  return (
    <div className="px-4 py-8 md:px-10 md:py-10">
      <h1 className="font-heading text-3xl text-[#171712]">Home</h1>
      {groups.length === 0 ? (
        <p className="mt-2 text-sm text-[#666358]">
          No groups yet. Create a group from the sidebar to get started.
        </p>
      ) : (
        <p className="mt-2 text-sm text-[#666358]">
          Select a group from the sidebar or open{" "}
          <Link
            href={`/groups/${groups[0].id}`}
            className="text-[#2F4BE0] underline"
          >
            {groups[0].name}
          </Link>
          .
        </p>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="px-4 py-8 text-sm text-[#666358] md:px-10">
          Loading...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
