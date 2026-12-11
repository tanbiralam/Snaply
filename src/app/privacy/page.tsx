import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Contact } from "@/components/LegalPage";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${site.name} handles your data: your images never leave your browser.`,
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="11 December 2026">
      <p>
        {site.name} is a free image toolkit that runs in your browser. The short version:{" "}
        <strong>your images never leave your device</strong>, there are no accounts, and we don’t sell or share anything
        about you.
      </p>

      <h2>Your images</h2>
      <p>
        Every tool processes images locally, using your browser’s own canvas, WebAssembly or GPU. Files you drop, paste
        or pick are never uploaded to a server, and we never see, store or keep copies of them. Closing the tab discards
        them.
      </p>

      <h2>What’s stored on your device</h2>
      <p>
        Some tools remember your last settings (colors, sizes, presets) in your browser’s local storage so they are
        there next time. This stays on your device, is never sent to us, and contains no images. You can clear it at any
        time from your browser’s site-data settings.
      </p>
      <p>{site.name} does not set cookies.</p>

      <h2>Analytics</h2>
      <p>
        We use <a href="https://vercel.com/docs/analytics/privacy-policy">Vercel Web Analytics</a> to count page views,
        so we know which tools people use. It works without cookies, does not track you across sites, and reports only
        aggregated data such as page, referrer, country, browser and device type. It cannot identify you personally.
      </p>

      <h2>Third parties</h2>
      <ul>
        <li>
          <strong>Hosting.</strong> The site is hosted on <a href="https://vercel.com/legal/privacy-policy">Vercel</a>.
          Like any web host, its servers receive standard request data (such as your IP address and browser) to deliver
          pages and keep the service secure.
        </li>
        <li>
          <strong>Background removal model.</strong> The first time you use Remove Background, your browser downloads an
          AI model from IMG.LY’s content network (staticimgly.com). Only the model files are downloaded; your image is
          processed on your device and is never sent to IMG.LY.
        </li>
        <li>
          <strong>External links.</strong> Links to GitHub, X or Unsplash take you to sites with their own privacy
          policies.
        </li>
      </ul>

      <h2>Children</h2>
      <p>
        {site.name} doesn’t knowingly collect personal information from anyone, including children, since it collects
        none at all.
      </p>

      <h2>Changes</h2>
      <p>
        If this policy changes, we’ll update this page and the date above. The source code is public on{" "}
        <a href={site.github}>GitHub</a>, so you can check what the site does yourself. See also our{" "}
        <Link href="/terms">Terms &amp; Conditions</Link>.
      </p>

      <h2>Contact</h2>
      <Contact />
    </LegalPage>
  );
}
