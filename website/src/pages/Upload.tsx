import { useEffect, useRef, useState } from "react";
import { UploadCloud, Trash2, Download, FileJson, Link2, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { KIND_LABELS, KIND_ORDER, slugId, type ContentKind, type ContentItem } from "@/lib/content";
import { putUpload, deleteUpload, getUploadMetaAll } from "@/lib/idb";
import { addUploadItem, removeUploadItem, refreshUploads, useCatalog } from "@/lib/catalog";
import { cn } from "@/lib/utils";

function detectKind(files: File[]): ContentKind | null {
  const ext = (f: File) => f.name.toLowerCase().split(".").pop() ?? "";
  if (files.length === 0) return null;
  if (files.every((f) => ["png", "jpg", "jpeg", "webp", "gif"].includes(ext(f)))) return "comic";
  if (files.every((f) => ["mp4", "webm", "mov", "m4v"].includes(ext(f)))) return "video";
  if (files.every((f) => ["docx", "pdf"].includes(ext(f)))) return "book";
  if (files.every((f) => ["md", "markdown", "txt"].includes(ext(f)))) return "doc";
  return null;
}

export function Upload() {
  const { loaded, items } = useCatalog();
  const inputRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<File[]>([]);
  const [kind, setKind] = useState<ContentKind>("doc");
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [tags, setTags] = useState("");
  const [link, setLink] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const uploadsList = items.filter((i) => i.origin === "upload");

  useEffect(() => {
    refreshUploads();
  }, []);

  const onFiles = (files: FileList | null) => {
    const arr = Array.from(files ?? []);
    setPicked(arr);
    const detected = detectKind(arr);
    if (detected) setKind(detected);
    if (arr.length && !title) {
      const first = arr[0].name.replace(/\.[^.]+$/, "");
      setTitle(arr.length > 1 ? `${first} + ${arr.length - 1} more` : first);
    }
  };

  const addLinkItem = () => {
    if (!link.trim() || !title.trim()) {
      setStatus("A video link needs both a title and a URL.");
      return;
    }
    const item: ContentItem = {
      id: slugId("vid"),
      kind: "video",
      title: title.trim(),
      description: desc.trim() || "External video added via the uploader.",
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      files: [],
      origin: "upload",
      addedAt: new Date().toISOString(),
      link: link.trim(),
    };
    // store metadata only (no blob) — use a zero-byte marker blob for idb rows
    putUpload({ id: item.id, name: "link", mime: "text/uri-list", blob: new Blob([item.link!]) }, item).then(() => {
      addUploadItem(item);
      refreshUploads();
      setStatus(`Added "${item.title}" (video link).`);
      resetForm();
    });
  };

  const resetForm = () => {
    setPicked([]);
    setTitle("");
    setDesc("");
    setTags("");
    setLink("");
    if (inputRef.current) inputRef.current.value = "";
  };

  const upload = async () => {
    if (picked.length === 0) {
      setStatus("Choose at least one file first.");
      return;
    }
    if (!title.trim()) {
      setStatus("Give your content a title.");
      return;
    }
    const id = slugId(kind);
    const stored: { path: string; name: string; mime: string; size: number }[] = [];
    for (const f of picked) {
      const blobId = `${id}-${f.name}`;
      await putUpload({ id: blobId, name: f.name, mime: f.type || "application/octet-stream", blob: f }, null);
      stored.push({ path: `idb://${blobId}`, name: f.name, mime: f.type, size: f.size });
    }
    const item: ContentItem = {
      id,
      kind,
      title: title.trim(),
      description: desc.trim() || `${stored.length} file(s) added via the uploader.`,
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      files: stored,
      origin: "upload",
      addedAt: new Date().toISOString(),
    };
    await putUpload({ id, name: "__meta__", mime: "application/json", blob: new Blob([JSON.stringify(item)]) }, item);
    addUploadItem(item);
    refreshUploads();
    setStatus(`Uploaded "${item.title}" — stored privately in this browser (IndexedDB).`);
    resetForm();
  };

  const remove = async (id: string) => {
    await deleteUpload(id);
    removeUploadItem(id);
    refreshUploads();
  };

  const exportManifest = () => {
    const items = uploadsList.map(({ id, kind, title, description, tags, files, addedAt, link }) =>
      ({ id, kind, title, description, tags, files, addedAt, ...(link ? { link } : {}) }));
    const manifest = { version: 1, generatedAt: new Date().toISOString(), items, note: "Merge these into website/public/content/manifest.json (and copy any committed files into public/content/) to redeploy the uploads site-wide." };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "content-manifest-upload.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importManifest = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      const items: Omit<ContentItem, "origin">[] = data.items ?? [];
      for (const it of items) {
        if (!it?.id || !it?.kind) continue;
        // Imported manifest entries reference repo paths (files must be committed);
        // store them as upload metadata pointing at repo paths.
        const item: ContentItem = { ...it, origin: "upload" };
        await putUpload({ id: item.id, name: "__meta__", mime: "application/json", blob: new Blob([JSON.stringify(item)]) }, item);
        addUploadItem(item);
      }
      await refreshUploads();
      setStatus(`Imported ${items.length} manifest entries.`);
    } catch {
      setStatus("That file did not look like a content manifest (expected JSON with an items array).");
    }
  };

  return (
    <div className="container max-w-4xl py-8">
      <h1 className="text-3xl font-extrabold">Content Uploader & Library Manager</h1>
      <p className="mt-2 text-muted-foreground">
        Add your own books (.docx/.pdf), docs (.md/.txt), comics (image sets), videos (.mp4 or a link),
        and stories. Uploads persist privately in <strong>this browser</strong> via IndexedDB — nothing is
        sent anywhere. To make an upload permanent for every visitor, export the manifest, commit the files
        into <code>website/public/content/</code>, merge the manifest, and redeploy (see the README).
      </p>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Add content</CardTitle>
          <CardDescription>Files stay local; the catalog updates immediately.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            className={cn(
              "flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors cursor-pointer",
              dragOver ? "border-primary bg-secondary/60" : "border-border hover:bg-secondary/30",
            )}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              onFiles(e.dataTransfer.files);
            }}
          >
            <UploadCloud className="h-10 w-10 text-primary" />
            <p className="mt-3 text-sm font-semibold">Drag files here, or click to browse</p>
            <p className="mt-1 text-xs text-muted-foreground">
              .docx · .pdf · .md · .txt · images (comic sets) · .mp4 — multiple images become one comic
            </p>
            <input
              ref={inputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => onFiles(e.target.files)}
            />
          </div>

          {picked.length > 0 && (
            <div className="rounded-lg border border-border bg-secondary/30 p-3 text-sm">
              <strong>{picked.length} file(s) selected:</strong>{" "}
              {picked.map((f) => f.name).join(", ")}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold">
              Type
              <Select value={kind} onChange={(e) => setKind(e.target.value as ContentKind)} className="mt-1">
                {KIND_ORDER.map((k) => (
                  <option key={k} value={k}>{KIND_LABELS[k]}</option>
                ))}
              </Select>
            </label>
            <label className="block text-sm font-semibold">
              Title
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Kopi-Talk Recipes" className="mt-1" />
            </label>
          </div>
          <label className="block text-sm font-semibold">
            Description
            <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What is this content about?" className="mt-1" />
          </label>
          <label className="block text-sm font-semibold">
            Tags (comma-separated)
            <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="recipes, sample, kaya" className="mt-1" />
          </label>

          <div className="flex flex-wrap gap-3">
            <Button onClick={upload} disabled={picked.length === 0}>
              <UploadCloud className="h-4 w-4" /> Upload {picked.length || ""} file{picked.length === 1 ? "" : "s"}
            </Button>
            <Button variant="ghost" onClick={resetForm}>Clear</Button>
          </div>

          <div className="rounded-lg border border-border p-4">
            <p className="flex items-center gap-2 text-sm font-semibold"><Link2 className="h-4 w-4 text-primary" /> …or add a video by link</p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://… (mp4 or video page)" />
              <Button variant="secondary" onClick={addLinkItem} className="shrink-0">Add link</Button>
            </div>
          </div>

          {status && (
            <p className="flex items-center gap-2 text-sm text-primary">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> {status}
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader className="flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle>Your uploads</CardTitle>
            <CardDescription>Stored in this browser only. Delete anytime.</CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={exportManifest}>
              <FileJson className="h-4 w-4" /> Export manifest
            </Button>
            <label className="inline-flex">
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && importManifest(e.target.files[0])}
              />
              <span className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-secondary px-3 text-xs font-semibold hover:bg-secondary/80">
                <Download className="h-3.5 w-3.5" /> Import
              </span>
            </label>
          </div>
        </CardHeader>
        <CardContent>
          {uploadsList.length === 0 && loaded ? (
            <p className="text-sm text-muted-foreground">No uploads yet in this browser.</p>
          ) : (
            <ul className="space-y-2">
              {uploadsList.map((u) => (
                <li key={u.id} className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3">
                  <div>
                    <p className="font-semibold text-sm">{u.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {KIND_LABELS[u.kind]} · {u.files.length} file(s) · added {new Date(u.addedAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {u.tags.slice(0, 2).map((t) => (
                      <Badge key={t} variant="outline">{t}</Badge>
                    ))}
                    <Button variant="ghost" size="icon" onClick={() => remove(u.id)} aria-label="Delete upload">
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
