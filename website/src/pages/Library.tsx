import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, BookOpen, FileText, Image as ImageIcon, Video, ScrollText, ExternalLink } from "lucide-react";
import { useCatalog, allItems } from "@/lib/catalog";
import { loadCatalog } from "@/lib/catalog";
import { KIND_LABELS, KIND_ORDER, type ContentKind, type ContentItem } from "@/lib/content";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

const KIND_ICONS: Record<ContentKind, React.ComponentType<{ className?: string }>> = {
  book: BookOpen,
  doc: FileText,
  comic: ImageIcon,
  video: Video,
  story: ScrollText,
};

export function Library() {
  const { loaded } = useCatalog();
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);

  useEffect(() => {
    loadCatalog();
  }, []);

  const items = allItems();
  const tags = useMemo(() => {
    const s = new Set<string>();
    items.forEach((i) => i.tags.forEach((t) => s.add(t)));
    return Array.from(s).sort();
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => {
      const matchesKind = true;
      const matchesQuery =
        !q ||
        i.title.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.tags.some((t) => t.toLowerCase().includes(q));
      const matchesTag = !tag || i.tags.includes(tag);
      return matchesKind && matchesQuery && matchesTag;
    });
  }, [items, query, tag]);

  if (!loaded) {
    return <div className="container py-20 text-center text-muted-foreground">Loading the library…</div>;
  }

  return (
    <div className="container py-8">
      <h1 className="text-3xl font-extrabold">Library</h1>
      <p className="mt-1 text-muted-foreground">
        Books, workbook, tutorials, comics, videos, and stories — plus everything you have uploaded
        privately in this browser.
      </p>

      <div className="mt-6 flex flex-col gap-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, descriptions, tags…"
              className="pl-9"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTag(null)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
              tag === null ? "bg-primary text-primary-foreground border-transparent" : "hover:bg-secondary",
            )}
          >
            All topics
          </button>
          {tags.map((t) => (
            <button
              key={t}
              onClick={() => setTag(t === tag ? null : t)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                tag === t ? "bg-primary text-primary-foreground border-transparent" : "hover:bg-secondary",
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {KIND_ORDER.map((kind) => {
        const kindItems = filtered.filter((i) => i.kind === kind);
        if (kindItems.length === 0) return null;
        const Icon = KIND_ICONS[kind];
        return (
          <section key={kind} className="mt-10">
            <h2 className="flex items-center gap-2 text-xl font-bold">
              <Icon className="h-5 w-5 text-primary" /> {KIND_LABELS[kind]}
              <span className="text-sm font-normal text-muted-foreground">({kindItems.length})</span>
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {kindItems.map((item) => (
                <ContentCard key={item.id} item={item} />
              ))}
            </div>
          </section>
        );
      })}

      {filtered.length === 0 && (
        <p className="py-16 text-center text-muted-foreground">
          Nothing matches that search yet — try another term, or upload your own content.
        </p>
      )}
    </div>
  );
}

function ContentCard({ item }: { item: ContentItem }) {
  const Icon = KIND_ICONS[item.kind];
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <div className="flex items-center justify-between">
          <Icon className="h-6 w-6 text-primary" />
          {item.origin === "upload" && <Badge variant="secondary">your upload</Badge>}
        </div>
        <CardTitle className="mt-2 text-base leading-snug">{item.title}</CardTitle>
        <CardDescription className="text-sm leading-relaxed line-clamp-3">{item.description}</CardDescription>
      </CardHeader>
      <CardFooter className="flex flex-wrap items-center gap-2">
        {item.tags.slice(0, 3).map((t) => (
          <Badge key={t} variant="outline">{t}</Badge>
        ))}
        <Button size="sm" className="ml-auto" onClick={() => (window.location.hash = `#/read/${item.id}`)}>
          Open <ExternalLink className="h-3.5 w-3.5" />
        </Button>
      </CardFooter>
    </Card>
  );
}
