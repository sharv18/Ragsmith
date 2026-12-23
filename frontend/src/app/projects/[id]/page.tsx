import { Suspense } from "react";
import { ProjectView } from "@/components/project-view";
import { Loading } from "@/components/states";

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectView key={id} projectId={encodeURIComponent(id)} />;
}

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <Suspense fallback={<Loading what="project" />}>
      <Content params={params} />
    </Suspense>
  );
}
