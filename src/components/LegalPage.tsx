import type { ReactNode } from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { site } from "@/lib/site";

// Shared shell for /privacy and /terms: plain reading column, styled via
// child selectors so the page files stay pure prose.
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-2xl px-4 pb-20 pt-12 md:px-6">
        <p className="font-mono text-2xs font-medium uppercase tracking-wider text-muted-foreground">
          Last updated · {updated}
        </p>
        <h1 className="mt-4 text-3xl font-bold">{title}</h1>
        <div className="mt-8 text-base leading-7 text-muted-foreground [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:decoration-muted-foreground/40 [&_a]:underline-offset-2 hover:[&_a]:decoration-foreground [&_h2]:mb-3 [&_h2]:mt-10 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground [&_li]:mt-1.5 [&_p]:mt-4 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </div>
      </main>
      <Footer />
    </div>
  );
}

export const CONTACT_EMAIL = "itzmetanbir@gmail.com";

export function Contact() {
  return (
    <p>
      Questions about this page? Email{" "}
      <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(site.name)}`}>{CONTACT_EMAIL}</a>.
    </p>
  );
}
