export default async function CustomerPortalPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return (
    <main>
      <h1>Project Portal</h1>
      <p>
        Portal for project <strong>{projectId}</strong> will show timeline, files, invoices, and
        SAXI chat starting Phase 2.
      </p>
    </main>
  );
}

