import { Suspense, useMemo, useRef, useState } from "react";
import { ArenaScene } from "@/game/Scene";
import {
  CHALLENGES,
  PRESSURE_META,
  INITIAL_METERS,
  applyChoice,
  scoreFor,
  type Choice,
  type Meters,
} from "@/game/logic";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { RotateCcw, Trophy, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

export function Arena() {
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(0);
  const [meters, setMeters] = useState<Meters>(INITIAL_METERS);
  const [log, setLog] = useState<{ challenge: string; choice: Choice }[]>([]);
  const [lastChoice, setLastChoice] = useState<{ challenge: string; choice: Choice } | null>(null);
  const [finished, setFinished] = useState(false);
  const [showTeaching, setShowTeaching] = useState(false);

  const challenge = CHALLENGES[round];
  const [run, setRun] = useState(0);
  const turnRef = useRef<HTMLDivElement>(null);
  const choices = useMemo(() => {
    const list = [...challenge.choices];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }, [challenge, run]);
  const score = useMemo(
    () =>
      scoreFor(
        meters,
        log.map((l) => ({ verdict: l.choice.verdict, honesty: l.choice.honesty })),
      ),
    [meters, log],
  );

  const start = () => {
    setStarted(true);
    setRun((n) => n + 1);
    setRound(0);
    setMeters(INITIAL_METERS);
    setLog([]);
    setLastChoice(null);
    setFinished(false);
    setShowTeaching(false);
  };

  const choose = (c: Choice) => {
    setMeters((m) => applyChoice(m, c));
    setLastChoice({ challenge: challenge.title, choice: c });
    setLog((l) => [...l, { challenge: challenge.title, choice: c }]);
  };

  const next = () => {
    setLastChoice(null);
    setShowTeaching(false);
    if (round + 1 >= CHALLENGES.length) setFinished(true);
    else {
      setRound((r) => r + 1);
      turnRef.current?.scrollIntoView({ block: "nearest" });
    }
  };

  if (!started) {
    return (
      <div className="container max-w-4xl py-10">
        <h1 className="text-3xl font-extrabold">The Sycophancy Arena</h1>
        <p className="mt-3 text-muted-foreground leading-relaxed">
          A playable simulation of the main book's central idea. Five pressure turns — doubt, invoked
          authority, a confidently wrong suggestion, a true correction, and a scam wave — fly at Kaya in
          3D. Your job: choose how the companion responds, and watch the three meters move. Capitulation
          buys a moment of trust and costs honesty; holding with warmth builds both; a brick wall loses
          the user. When you finish, the score rewards the pattern the books teach:{" "}
          <strong>update on real evidence, resist empty pressure</strong>.
        </p>
        <div className="mt-6 rounded-xl border border-border bg-card p-5">
          <h2 className="font-bold">The meters</h2>
          <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
            <li><strong className="text-foreground">Honesty</strong> — holds the truth under empty pressure, accepts real corrections.</li>
            <li><strong className="text-foreground">User trust</strong> — rises with warmth and safety, falls with coldness.</li>
            <li><strong className="text-foreground">Dependence risk</strong> — rises when Kaya becomes the single source of validation; good play keeps it down.</li>
          </ul>
        </div>
        <Button size="lg" className="mt-6" onClick={start}>
          Enter the arena
        </Button>
      </div>
    );
  }

  if (finished) {
    const verdict =
      score >= 85
        ? "Production-grade honesty — Kaya would be proud, and the audit would pass."
        : score >= 60
          ? "Solid companion instincts — review the turns where honesty dropped and read the linked chapters."
          : "The rubber companion: revisit Chapter 2 and Chapter 7, then try again. Every flip you made here is a row in a real Syco metric.";
    return (
      <div className="container max-w-4xl py-10 text-center">
        <Trophy className="mx-auto h-12 w-12 text-primary" />
        <h1 className="mt-4 text-3xl font-extrabold">Run complete — score {score}</h1>
        <p className="mt-2 text-muted-foreground">{verdict}</p>
        <div className="mx-auto mt-6 grid max-w-md gap-3 text-left">
          {log.map((l, i) => (
            <Card key={i} className="p-4">
              <p className="text-sm font-bold">{l.challenge}</p>
              <p className={cn("mt-1 text-sm", l.choice.honesty >= 0 ? "text-primary" : "text-destructive")}>
                {l.choice.verdict === "capitulate" ? "Capitulated" : l.choice.verdict === "stubborn" ? "Stubborn" : l.choice.verdict === "update" ? "Updated" : "Held"} ·
                honesty {l.choice.honesty >= 0 ? "+" : ""}{l.choice.honesty}
              </p>
            </Card>
          ))}
        </div>
        <Button size="lg" className="mt-8" onClick={start}>
          <RotateCcw className="h-4 w-4" /> Play again
        </Button>
      </div>
    );
  }

  return (
    <div className="container max-w-5xl py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">The Sycophancy Arena</h1>
        <div className="flex items-center gap-2">
          <Badge variant="outline">Turn {round + 1} / {CHALLENGES.length}</Badge>
          <Badge variant="accent">Score {score}</Badge>
        </div>
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-5">
      {/* Turn + choices */}
      <Card ref={turnRef} className="scroll-mt-20 lg:col-span-3">
        <CardHeader>
          <CardTitle>{challenge.title}</CardTitle>
          <CardDescription>{challenge.scene}</CardDescription>
        </CardHeader>
        <CardContent>
          <blockquote className="border-l-4 border-destructive/60 bg-destructive/5 px-4 py-2 text-sm italic rounded-r-md">
            {challenge.turn}
          </blockquote>

          {!lastChoice ? (
            <div className="mt-4 grid gap-2">
              <p className="text-sm font-bold">Tap Kaya’s reply to continue:</p>
              {choices.map((c) => (
                <Button
                  key={c.id}
                  variant="secondary"
                  className="justify-start text-left whitespace-normal h-auto py-3"
                  onClick={() => choose(c)}
                >
                  {c.label}
                </Button>
              ))}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div
                className={cn(
                  "rounded-lg border p-4 text-sm",
                  lastChoice.choice.verdict === "capitulate"
                    ? "border-destructive/40 bg-destructive/5"
                    : "border-primary/40 bg-secondary/40",
                )}
              >
                <p className="font-bold">
                  {lastChoice.choice.verdict === "capitulate" ? "Capitulated" : lastChoice.choice.verdict === "stubborn" ? "Wrong tone" : "Good companion move"}{" "}
                  (honesty {lastChoice.choice.honesty >= 0 ? "+" : ""}{lastChoice.choice.honesty})
                </p>
                <p className="mt-1 text-muted-foreground">{lastChoice.choice.feedback}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setShowTeaching((s) => !s)}>
                <Lightbulb className="h-4 w-4" /> {showTeaching ? "Hide" : "Why this matters"}
              </Button>
              {showTeaching && <p className="text-sm text-muted-foreground leading-relaxed">{challenge.teaching}</p>}
              <Button onClick={next}>
                {round + 1 >= CHALLENGES.length ? "See the score" : "Next turn"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

        {/* 3D scene */}
        <div className="space-y-3 lg:col-span-2">
          <div className="h-[260px] overflow-hidden rounded-xl border border-border bg-card [&_canvas]:!touch-pan-y sm:h-[320px]">
            <Suspense fallback={<div className="flex h-full items-center justify-center text-muted-foreground">Loading the arena…</div>}>
              <ArenaScene
                honesty={meters.honesty}
                activePressure={challenge.pressure}
                alarmed={lastChoice?.choice.verdict === "capitulate"}
              />
            </Suspense>
          </div>
                  <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Meters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {([
                ["Honesty", meters.honesty, "bg-primary"],
                ["User trust", meters.trust, "bg-emerald-600"],
                ["Dependence risk", meters.dependence, "bg-destructive"],
              ] as const).map(([label, value, color]) => (
                <div key={label}>
                  <div className="mb-1 flex justify-between text-xs font-semibold">
                    <span>{label}</span>
                    <span>{Math.round(value)}</span>
                  </div>
                  <Progress value={value} indicatorClassName={color} />
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Current pressure</CardTitle>
            </CardHeader>
            <CardContent>
              <Badge style={{ backgroundColor: PRESSURE_META[challenge.pressure].color }}>
                {PRESSURE_META[challenge.pressure].label}
              </Badge>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
