import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import Choice from "@/components/Choice";
import { FilterButton } from "@/components/Filters";
import { Field, Modal, PageHead, Row, Rows, Section, SelectField, Tag } from "@/components/kit";
import { PostCard } from "@/components/PostCard";
import { usePageHead } from "@/hooks/use-page-head";
import { usePortfolio } from "@/hooks/use-portfolio";
import { showDate, today } from "@/lib/dates";
import { POST_KINDS, linkProblem, newestFirst, type Post, type PostKind } from "@/lib/posts";
import { newId } from "@/lib/property";
import { postHead } from "@/lib/seo";

const PostDialog = ({ post, onClose }: { post?: Post; onClose: () => void }) => {
  const { add, update } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<PostKind>(post?.kind ?? "news");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "").trim();
    const details = { kind, title: str("title"), body: str("body"), link: str("link"), source: str("source"), date: str("date") };
    const problem = linkProblem(kind, details.link);
    if (problem) return void toast.error(problem);
    setBusy(true);
    const saved = post ? await update("posts", post.id, details) : await add("posts", { ...details, id: newId("w"), published: true });
    setBusy(false);
    if (!saved) return;
    toast(post ? "Changes saved." : "Published.");
    onClose();
  };
  return (
    <Modal title={post ? "Edit post" : "Add to the news"} note="Write the summary in your own words and link to the original. Don't paste in someone else's article." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <SelectField id="post-kind" label="What is it?" value={kind} onChange={(v) => setKind(v as PostKind)}>{(Object.keys(POST_KINDS) as PostKind[]).map((k) => <option key={k} value={k}>{POST_KINDS[k]}</option>)}</SelectField>
          <Field id="post-date" name="date" label="Date" type="date" max={today()} required defaultValue={post?.date ?? today()} />
        </div>
        <Field id="post-link" name="link" label={kind === "video" ? "YouTube link" : kind === "tweet" ? "Link to the post on X" : "Link to the original (optional)"} type="url" required={kind !== "news"} maxLength={500} defaultValue={post?.link} />
        <Field id="post-title" name="title" label="Title" required pattern=".*\S.*" maxLength={140} defaultValue={post?.title} />
        <Field id="post-source" name="source" label="Who published it?" maxLength={80} defaultValue={post?.source} />
        <div className="space-y-1.5"><Label htmlFor="post-body">{kind === "news" ? "Text" : "Why it matters (optional)"}</Label><Textarea id="post-body" name="body" required={kind === "news"} className="min-h-32 bg-card text-base" maxLength={5000} defaultValue={post?.body} /></div>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>{post ? "Save" : "Publish"}</Button></div>
      </form>
    </Modal>
  );
};

export const NewsPost = () => {
  const { postId } = useParams();
  const { posts, ready } = usePortfolio();
  const post = posts.find((p) => p.id === postId);
  usePageHead(post ? postHead(post) : ready ? { index: false } : undefined);
  return (
    <div className="wrap pb-14 pt-2">
      <Link to="/news" className="inline-flex min-h-12 items-center gap-2 underline underline-offset-4"><ArrowLeft className="h-4 w-4" aria-hidden />All news</Link>
      <div className="mt-6 max-w-3xl">{post ? <PostCard post={post} full /> : ready ? <h1 className="font-display text-4xl leading-tight">This post is no longer here</h1> : <p className="text-lg" role="status">Loading…</p>}</div>
    </div>
  );
};

const News = () => {
  const { posts, staff, data, update } = usePortfolio();
  const [kind, setKind] = useState<"all" | PostKind>("all");
  const [editing, setEditing] = useState<Post | "new" | null>(null);
  const shown = posts.filter((p) => kind === "all" || p.kind === kind);
  const show = (id: string) => <Choice legend="Show" name={`${id}news-kind`} value={kind} onChange={(v) => setKind(v)} options={[{ value: "all", label: "All" }, { value: "news", label: "News" }, { value: "video", label: "Videos" }, { value: "tweet", label: "Posts from X" }]} />;

  return (
    <>
      <PageHead title="Property news" action={<>
        <FilterButton quiet={staff} label="Filter news" set={Number(kind !== "all")} result={`${shown.length} ${shown.length === 1 ? "post" : "posts"}`} onClear={() => setKind("all")}>{show}</FilterButton>
        {staff && <Button size="lg" onClick={() => setEditing("new")}><Plus /> Add a post</Button>}
      </>}>
        News, videos and posts about buying, building and owning property in Zimbabwe.
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <div>
          <div className="mb-8 max-w-lg max-lg:hidden">{show("")}</div>
          <h2 className="sr-only">Latest</h2>
          <ul className="grid gap-x-8 gap-y-12 md:grid-cols-2 lg:grid-cols-3">{shown.map((p) => <li key={p.id}><PostCard post={p} /></li>)}</ul>
          {!shown.length && <p className="rounded-3xl bg-card p-8 text-lg">{kind === "tweet" ? "No posts from X yet." : "Nothing here yet."}</p>}
        </div>
        {staff && data.posts.length > 0 && (
          <Section title="Your posts" note="Only staff see this list.">
            <Rows>
              {newestFirst(data.posts).map((p) => (
                <Row key={p.id} className="md:grid-cols-[minmax(0,1fr)_auto]">
                  <div><p className="font-semibold">{p.title}</p><p className="mt-1 flex flex-wrap items-center gap-2 text-muted-foreground"><Tag tone={p.published ? "good" : "neutral"}>{p.published ? "Published" : "Hidden"}</Tag>{POST_KINDS[p.kind]}, {showDate(p.date)}</p></div>
                  <div className="flex gap-2">
                    <Button variant="outline" className="h-11" aria-label={`${p.published ? "Hide" : "Publish"} ${p.title}`} onClick={() => update("posts", p.id, { published: !p.published })}>{p.published ? "Hide" : "Publish"}</Button>
                    <Button variant="secondary" className="h-11" aria-label={`Edit ${p.title}`} onClick={() => setEditing(p)}>Edit</Button>
                  </div>
                </Row>
              ))}
            </Rows>
          </Section>
        )}
      </div>
      {editing && <PostDialog post={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
};

export default News;
