import { Routes, Route } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { Home } from "@/pages/Home";
import { Library } from "@/pages/Library";
import { Reader } from "@/pages/Reader";
import { Checklists } from "@/pages/Checklists";
import { Arena } from "@/pages/Arena";
import { Upload } from "@/pages/Upload";
import { About } from "@/pages/About";

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/library" element={<Library />} />
        <Route path="/read/:itemId" element={<Reader />} />
        <Route path="/checklists" element={<Checklists />} />
        <Route path="/arena" element={<Arena />} />
        <Route path="/upload" element={<Upload />} />
        <Route path="/about" element={<About />} />
        <Route
          path="*"
          element={
            <div className="container py-20 text-center text-muted-foreground">
              Page not found — head back to the <a className="underline" href="#/">library</a>.
            </div>
          }
        />
      </Routes>
    </Layout>
  );
}
