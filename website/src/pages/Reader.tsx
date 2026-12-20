import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Download, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { loadCatalog, allItems } from "@/lib/catalog";
import { useCatalog } from "@/lib/catalog";
import { getUploadBlob } from "@/lib/idb";
import type { ContentItem, ContentFile } from "@/lib/content";
import { MarkdownView } from "@/components/MarkdownView";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

function baseUrl(): string {
  const base = (import.meta as any).env?.BASE_URL ?? "/";
  return base.endsWith("/") ? base : base + "/";
}

/** Resolve a catalog file to a fetchable URL (seeded path or IndexedDB blob). */
async function resolveFile(item: ContentItem, file: ContentFile): Promise<string> {
  if (item.origin === "upload" && file.path.startsWith("idb://")) {
    const rec = await getUploadBlob(file.path.slice("idb://".length));
    if (rec) return URL.createObjectURL(rec.blob);
  }
  const p = file.path.replace(/^\//, "");
  return baseUrl() + p;
}

export function Reader() {
  const { itemId } = useParams();
  const { loaded } = useCatalog();
  const [md, setMd] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pageIdx, setPageIdx] = useState(0);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [bookLinks, setBookLinks] = useState<{ name: string; url: string }[]>([]);

  const item = allItems().find((i) => i.id === itemId);

  useEffect(() => {
    if (!loaded) loadCatalog();
  }, [loaded]);

  useEffect(() => {
    if (!item) return;
    let revoked: string[] = [];
    setMd(null);
    setErr(null);
    setVideoUrl(null);
    (async () => {
      try {
        if (item.kind === "doc" || item.kind === "story") {
          const f = item.files[0];
          const url = await resolveFile(item, f);
          const res = await fetch(url);
          if (!res.ok) throw new Error(`Could not load ${f.name}`);
          setMd(await res.text());
        } else if (item.kind === "book") {
          const links = [];
          for (const f of item.files) {
            const url = await resolveFile(item, f);
            links.push({ name: f.name, url });
            revoked.push(url);
          }
          setBookLinks(links);
        } else if (item.kind === "video") {
          if (item.link) {
            setVideoUrl(item.link);
          } else if (item.files[0]) {
            const url = await resolveFile(item, item.files[0]);
            setVideoUrl(url);
            revoked.push(url);
          }
        }
      } catch (e: any) {
        setErr(e.message ?? String(e));
      }
    })();
    return () => revoked.forEach((u) => URL.revokeObjectURL(u));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, loaded]);

  if (!loaded) {
    return <div className="container py-20 text-center text-muted-foreground">Loading…</div>;
  }
  if (!item) {
    return (
      <div className="container py-20 text-center text-muted-foreground">
        Content not found. <Link className="underline" to="/library">Back to the library</Link>.
      </div>
    );
  }

  const comicFile = item.files[pageIdx];

  return (
    <div className="container max-w-4xl py-8">
      <Link to="/library" className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to library
      </Link>
      <h1 className="mt-4 text-2xl font-extrabold sm:text-3xl">{item.title}</h1>
      <p className="mt-2 text-muted-foreground">{item.description}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {item.origin === "upload" && <Badge variant="secondary">your upload</Badge>}
        {item.tags.map((t) => (
          <Badge key={t} variant="outline">{t}</Badge>
        ))}
      </div>

      {err && (
        <Card className="mt-6 border-destructive/40">
          <CardContent className="pt-5 text-destructive">Could not open this content: {err}</CardContent>
        </Card>
      )}

      {/* Books: cover + downloads */}
      {item.kind === "book" && (
        <div className="mt-6 grid gap-4">
          {item.poster && (
            <img src={item.poster.startsWith("idb") ? undefined : item.poster} alt="" className="hidden" />
          )}
          <div className="rounded-xl border border-border bg-secondary/40 p-6 text-center">
            <p className="text-sm text-muted-foreground">
              This item is a formatted Word document — download it to read, print, or edit. The workbook
              pairs with the main book chapter by chapter; the tutorial series covers the same ground in
              Markdown below in the library.
            </p>
          </div>
          {bookLinks.map((l) => (
            <a
              key={l.name}
              href={l.url}
              download={l.name}
              className="flex items-center justify-between rounded-lg border border-border bg-card px-5 py-4 hover:bg-secondary/50 transition-colors"
            >
              <span className="font-semibold">{l.name}</span>
              <span className="inline-flex items-center gap-2 text-sm text-accent">
                <Download className="h-4 w-4" /> Download
              </span>
            </a>
          ))}
        </div>
      )}

      {/* Videos */}
      {item.kind === "video" && videoUrl && (
        <div className="mt-6">
          {item.link ? (
            <div className="rounded-xl border border-border bg-card p-6 text-center">
              <p className="mb-4 text-sm text-muted-foreground">This video is hosted externally:</p>
              <a href={item.link} target="_blank" rel="noreferrer">
                <Button>
                  Open video <ExternalLink className="h-4 w-4" />
                </Button>
              </a>
            </div>
          ) : (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <video src={videoUrl} controls className="w-full rounded-xl border border-border bg-black" />
          )}
        </div>
      )}

      {/* Comics: page viewer */}
      {item.kind === "comic" && item.files.length > 0 && (
        <ComicViewer item={item} pageIdx={pageIdx} setPageIdx={setPageIdx} file={comicFile} />
      )}

      {/* Docs & stories: markdown */}
      {md !== null && <div className="mt-6 rounded-xl border border-border bg-card p-5 sm:p-8"><MarkdownView text={md} /></div>}
    </div>
  );
}

function ComicViewer({
  item,
  pageIdx,
  setPageIdx,
  file,
}: {
  item: ContentItem;
  pageIdx: number;
  setPageIdx: (n: number) => void;
  file?: ContentFile;
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let objectUrl: string | null = null;
    (async () => {
      if (!file) return;
      objectUrl = await resolveFile(item, file);
      setUrl(objectUrl);
    })();
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file?.path, item.id]);

  if (!file) return null;
  return (
    <div className="mt-6">
      <div className="flex items-center justify-between">
        <Button variant="secondary" size="sm" disabled={pageIdx === 0} onClick={() => setPageIdx(Math.max(0, pageIdx - 1))}>
          <ChevronLeft className="h-4 w-4" /> Previous
        </Button>
        <span className="text-sm text-muted-foreground">
          Page {pageIdx + 1} of {item.files.length} — {file.name}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={pageIdx >= item.files.length - 1}
          onClick={() => setPageIdx(Math.min(item.files.length - 1, pageIdx + 1))}
        >
          Next <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
      <div className="mt-4 rounded-xl border border-border bg-card p-4">
        {url ? (
          <img src={url} alt={file.name} className="mx-auto max-h-[70vh] w-auto max-w-full rounded-lg" />
        ) : (
          <div className="flex h-64 items-center justify-center text-muted-foreground">Loading page…</div>
        )}
        {file.mime?.startsWith("text/") ? (
          <div className="mt-3">
            <TextPage item={item} file={file} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function TextPage({ item, file }: { item: ContentItem; file: ContentFile }) {
  const [text, setText] = useState("");
  useEffect(() => {
    (async () => {
      const url = await resolveFile(item, file);
      setText(await (await fetch(url)).text());
    })();
  }, [item.id, file.path]);
  return <p className="text-center text-sm text-muted-foreground whitespace-pre-line">{text}</p>;
}
