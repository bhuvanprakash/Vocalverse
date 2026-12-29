import { Page } from "@/lib/components/SiteNav";
import { Lab } from "@/lib/components/lab/Lab";

export const metadata = { title: "Lab" };

export default function LabPage() {
  return (
    <Page current="lab">
      <Lab />
    </Page>
  );
}
