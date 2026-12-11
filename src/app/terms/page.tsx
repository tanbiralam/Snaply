import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Contact } from "@/components/LegalPage";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: `The terms for using ${site.name}, a free in-browser image toolkit.`,
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms & Conditions" updated="11 December 2026">
      <p>
        By using {site.name} ({site.url.replace("https://", "")}) you agree to these terms. If you don’t agree, please
        don’t use the site.
      </p>

      <h2>The service</h2>
      <p>
        {site.name} provides free image tools that run entirely in your browser. There are no accounts, fees or usage
        limits. We may change, add or remove tools, or take the site down, at any time without notice.
      </p>

      <h2>Your content</h2>
      <ul>
        <li>You keep all rights to the images and text you use with {site.name}. We never receive them.</li>
        <li>
          You are responsible for having the rights to anything you edit, and for how you use the results, including the
          links and text you put into QR codes.
        </li>
        <li>
          Don’t use {site.name} to make anything unlawful, infringing, deceptive or harmful, such as QR codes that point
          to phishing or malware.
        </li>
      </ul>

      <h2>What you make</h2>
      <p>
        Images you create or export are yours to use, including commercially. Built-in backgrounds and gradients may be
        used in your exports. Landing-page photos are from <a href="https://unsplash.com/license">Unsplash</a> and
        remain under their license.
      </p>

      <h2>Accuracy</h2>
      <p>
        Tools like Redact, Remove Background and Metadata do their best but can miss things. Always check the result
        before you share it, especially when removing sensitive information. The QR scan check is a guide, not a
        guarantee: test your code with the devices your audience will use.
      </p>

      <h2>Open source</h2>
      <p>
        The source code is available on <a href={site.github}>GitHub</a> under the license published there. That license
        governs your use of the code.
      </p>

      <h2>No warranty</h2>
      <p>
        {site.name} is provided <strong>“as is”</strong> and “as available”, without warranties of any kind, express or
        implied, including fitness for a particular purpose. We don’t promise the site will be uninterrupted, error-free
        or that results will meet your needs.
      </p>

      <h2>Limitation of liability</h2>
      <p>
        To the fullest extent allowed by law, we are not liable for any loss or damage arising from your use of{" "}
        {site.name}, including lost data, lost profits or problems caused by exported files. Keep your own copies of
        original images.
      </p>

      <h2>Changes</h2>
      <p>
        We may update these terms; the date above shows the latest version. Continuing to use the site means you accept
        the updated terms. How we handle data is described in our <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>Contact</h2>
      <Contact />
    </LegalPage>
  );
}
