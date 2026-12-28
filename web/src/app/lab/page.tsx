import { Page } from "@/lib/components/SiteNav";
import { Lab } from "@/lib/components/lab/Lab";

export default function LabPage() {
  return (
    <Page current="lab" title="What can a voice model perform?" intro="Start with what we heard, then run your own tests and write down what happened.">
      <Lab />
    </Page>
  );
}
