import { Page } from "@/lib/components/SiteNav";
import { Playground } from "@/lib/components/playground/Playground";

export default function PlaygroundPage() {
  return (
    <Page current="playground" title="Cast the wrong voice on purpose.">
      <Playground />
    </Page>
  );
}
