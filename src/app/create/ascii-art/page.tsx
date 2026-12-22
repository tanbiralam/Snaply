import type { Metadata } from "next";
import { getTool, toolPath } from "@/lib/registry/tools";
import AsciiEditor from "./AsciiEditor";

const tool = getTool("create", "ascii-art");

export const metadata: Metadata = {
  title: tool?.name,
  description: tool?.description,
  alternates: { canonical: tool ? toolPath(tool) : undefined },
};

export default function AsciiArtPage() {
  return <AsciiEditor />;
}
