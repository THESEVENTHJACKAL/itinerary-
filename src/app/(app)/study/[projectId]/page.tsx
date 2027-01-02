import { StudyProjectDetailView } from '@/components/study/study-project-detail-view';

export default async function StudyProjectDetailPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <StudyProjectDetailView projectId={projectId} />;
}
