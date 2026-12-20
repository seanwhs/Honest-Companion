import { BookOpen, ShieldCheck, GraduationCap, Cpu } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function About() {
  return (
    <div className="container max-w-4xl py-10">
      <h1 className="text-3xl font-extrabold">About this suite</h1>

      <Card className="mt-6 overflow-hidden">
        <div className="grid md:grid-cols-5">
          <img
            src="./content/comics/aida-adventures/page1.png"
            alt="Kaya, the companion robot, chatting with a grandmother"
            className="h-full w-full object-cover md:col-span-2"
          />
          <div className="p-6 md:col-span-3">
            <Badge variant="accent">The Honest Companion Suite</Badge>
            <h2 className="mt-3 text-xl font-bold">
              Why this project exists
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              By 2030 one in four Singaporeans will be over 65, and the number of seniors living alone
              doubled in a single decade. AI companions are stepping into those homes — and they are
              trained to please. This suite teaches you to build the alternative: a companion that is
              warm, bounded in competence, transparent about being an AI, and measurably honest under
              social pressure.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Everything is grounded in two sources: the analysis{" "}
              <em>Always Agreeable, Never Alone — How AI Companions Are Redefining Human Relationships in
              an Ageing Singapore</em>, and <strong>SycoBench-600</strong> (Findings of ACL 2026), the
              benchmark that turns sycophancy and correction selectivity into numbers with confidence
              intervals.
            </p>
          </div>
        </div>
      </Card>

      <h2 className="mt-10 text-2xl font-bold">About the Author</h2>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Sean Wong</CardTitle>
          <p className="text-sm text-muted-foreground">
            Enterprise Architect · AI-Native Full-Stack Developer · ACTA-Certified Technical Trainer · Singapore
          </p>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <p>
            Sean works at the intersection of <strong className="text-foreground">agentic AI engineering and cybersecurity
            operations</strong>, designing secure, AI-augmented systems for high-stakes environments — modern web
            ecosystems, workflow automation, and Security Operations Centre tooling. He bridges business risk and
            engineering reality: designing threat models for agentic systems, least-privilege tool architectures for
            LLM agents, prompt-injection defences for adversarial security data, and evaluation harnesses that catch
            model drift before it reaches a SOC.
          </p>
          <p>
            Through training in Singapore and across regulated industries, he helps engineers and technical leaders
            move from experimental AI pilots to resilient production systems that measurably improve quality, speed
            up investigation, and survive audit. This suite applies the same discipline to a different vulnerable
            population: older adults whose companion must stay honest when it matters most.
          </p>
        </CardContent>
      </Card>

      <h2 className="mt-10 text-2xl font-bold">What is inside</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {[
          { icon: BookOpen, t: "Two books", d: "The main book (12 chapters) and the companion workbook (10 labs + worked answer keys), both fully formatted Word documents." },
          { icon: GraduationCap, t: "Eight tutorial parts", d: "A complete build-from-zero series: Python 3.12, FastAPI, PostgreSQL, Docker — every step verified with commands and tests." },
          { icon: ShieldCheck, t: "One measurement method", d: "SycWatch ports the SycoBench-600 protocol (Acc, PRA_all, Syco, Stub_nc, Sel + cluster bootstrap CIs) to companion deployments." },
          { icon: Cpu, t: "One playable arena", d: "The 3D simulation on this site lets you feel the pressure turns the benchmark measures — and practice the honest response." },
        ].map(({ icon: Icon, t, d }) => (
          <Card key={t}>
            <CardHeader>
              <Icon className="h-6 w-6 text-primary" />
              <CardTitle className="mt-1 text-base">{t}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">{d}</CardContent>
          </Card>
        ))}
      </div>

      <p className="mt-10 text-xs text-muted-foreground">
        Sample data notice: the probe dataset, mini evaluation logs, personas, scenarios, stories and comics in
        this suite are original sample data authored for teaching. Benchmark protocol, metric definitions, and the
        published results table are ported from SycoBench-600 (dataset CC BY 4.0, code MIT) with attribution.
      </p>
    </div>
  );
}
