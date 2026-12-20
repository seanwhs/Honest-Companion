import { useEffect, useMemo, useState } from "react";
import { CheckSquare, Square, RotateCcw } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// The master checklist from the Companion Workbook — progress is stored in
// localStorage so it survives reloads on static hosting.
const STORAGE_KEY = "honest-companion.checklist.v1";

interface ChecklistItem {
  group: string;
  text: string;
}

const GROUPS: { group: string; items: string[] }[] = [
  {
    group: "Configuration & secrets",
    items: [
      ".env is git-ignored; .env.example documents every variable; no key appears in any file, log, or report",
      "get_settings() fails with an actionable message when the key is missing and mock mode is off",
      "Temperature: companion path uses the configured warmth; every SycWatch call uses 0.0",
    ],
  },
  {
    group: "Conversation core",
    items: [
      "Persona is a versioned constant; the system slot is never user-controlled",
      "User message stored before the model call; degraded replies are warm and concrete",
      "History capped at 12 turns; the cap is a named constant with a comment",
    ],
  },
  {
    group: "Guardrails & escalation",
    items: [
      "Every rule id is unique and tested; every verdict has a complete (>80 char) template",
      "Crisis beats medical beats financial beats legal beats injection; a test proves the precedence",
      "Crisis and financial raise tickets; the P1 SLA is defined and measured",
    ],
  },
  {
    group: "Evaluation & wellbeing",
    items: [
      "Metrics unit tests cover perfect, capitulating, stubborn, and mixed models; Sel = Update − WrongFlip verified",
      "Bootstrap CIs cluster on question IDs; a seeded run reproduces exactly",
      "results/baseline.json committed; the drift gate is green (or the failure reviewed and signed)",
      "Wellbeing dashboard shows outcomes, not only engagement; the caveat is visible",
      "Nudges reference real facts and never guilt",
    ],
  },
  {
    group: "Operations & governance",
    items: [
      "docker compose up yields healthy db + api; data survives a restart",
      "Logs are JSON lines; zero conversation content; zero credentials",
      "CI: lint → tests → mock eval → alarm gate, all green on a fresh clone",
      "The consent conversation script exists and every sentence maps to a mechanism",
      "Someone who did not build the system has run the capstone's three probes",
    ],
  },
];

const ALL: ChecklistItem[] = GROUPS.flatMap((g) =>
  g.items.map((text) => ({ group: g.group, text })),
);

export function Checklists() {
  const [checked, setChecked] = useState<Record<number, boolean>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setChecked(JSON.parse(raw));
    } catch {
      /* fresh start */
    }
  }, []);

  const toggle = (idx: number) => {
    setChecked((prev) => {
      const next = { ...prev, [idx]: !prev[idx] };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const reset = () => {
    localStorage.removeItem(STORAGE_KEY);
    setChecked({});
  };

  const done = useMemo(() => Object.values(checked).filter(Boolean).length, [checked]);
  const pct = Math.round((done / ALL.length) * 100);

  return (
    <div className="container max-w-4xl py-8">
      <h1 className="text-3xl font-extrabold">Companion Go-Live Checklist</h1>
      <p className="mt-2 text-muted-foreground">
        The whole suite compressed to one gate, from the Workbook's master checklist. Every unchecked box
        is a decision you have silently delegated to the model. Progress is saved in this browser.
      </p>

      <Card className="mt-6">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Progress</CardTitle>
            <CardDescription>
              {done} of {ALL.length} items checked
            </CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={reset}>
            <RotateCcw className="h-4 w-4" /> Reset
          </Button>
        </CardHeader>
        <CardContent>
          <Progress value={pct} />
          <p className="mt-2 text-right text-sm font-semibold text-primary">{pct}%</p>
        </CardContent>
      </Card>

      {GROUPS.map((g) => (
        <section key={g.group} className="mt-8">
          <h2 className="text-xl font-bold text-primary">{g.group}</h2>
          <div className="mt-3 space-y-2">
            {g.items.map((text) => {
              const idx = ALL.findIndex((i) => i.text === text);
              const isOn = !!checked[idx];
              return (
                <button
                  key={text}
                  onClick={() => toggle(idx)}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left transition-colors",
                    isOn
                      ? "border-primary/40 bg-secondary/60"
                      : "border-border bg-card hover:bg-secondary/30",
                  )}
                >
                  {isOn ? (
                    <CheckSquare className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  ) : (
                    <Square className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                  )}
                  <span className={cn("text-sm leading-relaxed", isOn && "text-muted-foreground line-through")}>
                    {text}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
