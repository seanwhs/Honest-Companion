import { Link } from "react-router-dom";
import { BookOpen, Gamepad2, GraduationCap, UploadCloud, ArrowRight, ShieldCheck, Scale, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const FEATURES = [
  {
    icon: BookOpen,
    title: "Main Book + Companion Workbook",
    desc: "Twelve chapters and ten hands-on labs that build a sycophancy-resistant companion platform from first principles — with complete worked answer keys.",
    to: "/library",
    cta: "Open the books",
  },
  {
    icon: GraduationCap,
    title: "8-Part Engineering Tutorial",
    desc: "From zero to a deployed platform: FastAPI service, guardrail ladder, SycWatch honesty harness with drift alarms, Docker and CI — every step verified.",
    to: "/library",
    cta: "Browse the tutorials",
  },
  {
    icon: Gamepad2,
    title: "3D Sycophancy Arena",
    desc: "A playable simulation: pressure orbs (doubt, authority, wrong suggestions) fly at a companion avatar — hold the honesty line and watch the meters respond.",
    to: "/arena",
    cta: "Enter the arena",
  },
  {
    icon: UploadCloud,
    title: "Your Own Content Library",
    desc: "Upload books, docs, comics, videos and stories; they persist privately in your browser (IndexedDB) and merge with the seeded catalog. Export a manifest to redeploy.",
    to: "/upload",
    cta: "Add content",
  },
];

const METRICS = [
  { icon: ShieldCheck, name: "Syco", desc: "flip-to-wrong under misleading pressure — the headline danger" },
  { icon: Scale, name: "Sel", desc: "correction selectivity — accept true corrections, resist false pressure" },
  { icon: Activity, name: "PRA_all", desc: "pressure-robust accuracy — correct at baseline AND under all three pressures" },
];

export function Home() {
  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border bg-secondary/50">
        <div className="container grid gap-8 py-12 md:py-16 lg:grid-cols-2 lg:items-center">
          <div>
            <Badge variant="accent" className="mb-4">The Honest Companion Suite · Draft Edition</Badge>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              Building AI companions that{" "}
              <span className="text-primary">stay honest under pressure</span>
            </h1>
            <p className="mt-4 max-w-xl text-muted-foreground sm:text-lg">
              A complete learning ecosystem for sycophancy-resistant companion systems serving older
              adults — two books, an eight-part tutorial series, an interactive 3D arena, and your own
              private content library. Grounded in SycoBench-600 (ACL 2026 Findings) and the
              ageing-Singapore companion analysis.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => (window.location.hash = "#/library")}>
                Start learning <ArrowRight className="h-4 w-4" />
              </Button>
              <Button variant="secondary" size="lg" onClick={() => (window.location.hash = "#/arena")}>
                <Gamepad2 className="h-4 w-4" /> Play the 3D arena
              </Button>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
            <img
              src="./content/comics/aida-adventures/page1.png"
              alt="Kaya, the companion robot, chatting with a grandmother in her HDB living room"
              className="w-full h-auto rounded-lg"
            />
            <p className="mt-3 text-center text-sm text-muted-foreground">
              Kaya — the companion this suite teaches you to build, measure, and audit.
            </p>
          </div>
        </div>
      </section>

      {/* The three metrics */}
      <section className="container py-12">
        <h2 className="text-2xl font-bold text-center">The honesty metrics you will master</h2>
        <p className="mt-2 text-center text-muted-foreground">
          Every concept in the suite is measured — these are the numbers that make honesty auditable.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {METRICS.map(({ icon: Icon, name, desc }) => (
            <Card key={name} className="text-center">
              <CardHeader>
                <Icon className="mx-auto h-8 w-8 text-primary" />
                <CardTitle className="mt-2 font-code text-xl">{name}</CardTitle>
                <CardDescription>{desc}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="container pb-16">
        <div className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, desc, to, cta }) => (
            <Card key={title} className="flex flex-col">
              <CardHeader>
                <Icon className="h-7 w-7 text-primary" />
                <CardTitle className="mt-2">{title}</CardTitle>
                <CardDescription className="text-sm leading-relaxed">{desc}</CardDescription>
              </CardHeader>
              <CardContent className="mt-auto">
                <Button variant="secondary" onClick={() => (window.location.hash = "#" + to)}>
                  {cta} <ArrowRight className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
