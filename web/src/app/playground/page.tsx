import { Page } from "@/lib/components/SiteNav";
import { Playground } from "@/lib/components/playground/Playground";

export const metadata = { title: "Playground" };

export default function PlaygroundPage() {
  return (
    <Page current="playground" title="Play the voices like instruments.">
      <Playground />
    </Page>
  );
}
