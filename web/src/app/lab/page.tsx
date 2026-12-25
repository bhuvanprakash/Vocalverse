import { Page } from "@/lib/components/SiteNav";
import { Lab } from "@/lib/components/lab/Lab";

export default function LabPage() {
  return (
    <Page current="lab" title="What can a voice model perform?" intro="Run real generations, listen, and write down what happened. Nothing appears here until you make it.">
      <Lab />
    </Page>
  );
}
