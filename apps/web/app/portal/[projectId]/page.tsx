import CustomerPortalClient from './client-portal';

export default async function CustomerPortalPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return <CustomerPortalClient projectId={projectId} />;
}
