export const dynamic = "force-dynamic";

import { PageHeader } from "@/components/ui/page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";


function envStatus(name: string): { set: boolean; note: string } {
  const set = Boolean(process.env[name]);
  return {
    set,
    note: set ? "configured — extraction uses the AI model" : "not set — deterministic rule-based extractor is used",
  };
}

export default function SettingsPage() {
  const ai = envStatus("OPENAI_API_KEY");
  return (
    <div>
      <PageHeader
        title="Settings"
        description="Prototype configuration. This build is a single-factory demo without authentication."
      />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>AI extraction provider</CardTitle>
              <CardDescription>
                Set OPENAI_API_KEY (and optionally OPENAI_BASE_URL, OPENAI_MODEL) to use a model for
                extraction. Without a key, the deterministic rule-based extractor handles the six
                incident categories. All output is validated with a strict schema either way.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <p className="flex items-center gap-2 text-sm">
              <Badge tone={ai.set ? "ok" : "warn"}>{ai.set ? "active" : "fallback"}</Badge>
              {ai.note}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Approval policy</CardTitle>
              <CardDescription>Consequential actions require a human decision.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-muted">
            <p>· Recommended actions start as PENDING and change nothing on their own.</p>
            <p>· Approving applies the action&apos;s deterministic state change and logs it.</p>
            <p>· Rejecting records the decision only.</p>
            <p>· In this prototype the production manager (Priya Nair) is the approving actor.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Factory</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="text-xs text-muted">
            <p className="font-medium text-foreground">Shree Balaji Precision Components</p>
            <p>Bhosari Industrial Estate, Pune, Maharashtra</p>
            <p className="mt-2">
              Demo data is re-seeded with <code className="rounded bg-unknown-soft px-1">npx prisma db seed</code>.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Dictation (Wispr Flow)</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="text-xs text-muted">
            <p>
              The report page is a plain text input: dictate with Wispr Flow anywhere on the page and the
              text lands in the box like typed input. No microphone integration is bundled — that is
              Wispr Flow&apos;s job at the OS level.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
