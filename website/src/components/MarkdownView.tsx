import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";

/** Renders markdown with GFM tables/checklists and highlighted code fences. */
export function MarkdownView({ text }: { text: string }) {
  return (
    <div className="prose-honest">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children, ...props }: any) {
            const match = /language-(\w+)/.exec(className || "");
            const raw = String(children).replace(/\n$/, "");
            if (!match && !raw.includes("\n")) {
              return <code {...props}>{raw}</code>;
            }
            return (
              <SyntaxHighlighter
                style={oneDark}
                language={match?.[1] ?? "text"}
                PreTag="div"
                customStyle={{ margin: 0, borderRadius: "0.5rem" }}
              >
                {raw}
              </SyntaxHighlighter>
            );
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
