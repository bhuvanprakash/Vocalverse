import { Page } from "@/lib/components/SiteNav";
import { ProjectList } from "@/lib/components/ProjectList";

export const metadata = { title: "Projects" };

export default function ProjectsPage() {
  return (
    <Page current="projects" title="Your worlds" intro="Saved in this browser, on this device.">
      <ProjectList />
    </Page>
  );
}
