import { useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/kit";
import { showDate } from "@/lib/dates";
import { POST_KINDS, tweetId, youtubeId, type Post } from "@/lib/posts";

/** YouTube and X load only when someone asks, which saves data and keeps them from tracking every visitor */
const Embed = ({ post }: { post: Post }) => {
  const [open, setOpen] = useState(false);
  const video = post.kind === "video" ? youtubeId(post.link) : null;
  const tweet = post.kind === "tweet" ? tweetId(post.link) : null;
  if (video) {
    return open
      ? <iframe className="aspect-video w-full rounded-3xl bg-secondary" src={`https://www.youtube-nocookie.com/embed/${video}?autoplay=1`} title={post.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      : <button type="button" onClick={() => setOpen(true)} aria-label={`Play from YouTube: ${post.title}`} className="group grid aspect-video w-full place-items-center rounded-3xl bg-secondary text-secondary-foreground"><span className="flex flex-col items-center gap-3"><span className="grid h-16 w-16 place-items-center rounded-full bg-white text-black group-hover:bg-white/85"><Play className="ml-1 h-7 w-7 fill-current" aria-hidden /></span>Play from YouTube</span></button>;
  }
  if (tweet) {
    return open
      ? <iframe className="h-[34rem] w-full rounded-3xl bg-card" src={`https://platform.twitter.com/embed/Tweet.html?id=${tweet}&dnt=true`} title={post.title} />
      : <Button variant="outline" className="h-11 self-start" onClick={() => setOpen(true)}>Show the post from X</Button>;
  }
  return null;
};

export const PostCard = ({ post, full = false }: { post: Post; full?: boolean }) => {
  const Title = full ? "h1" : "h3";
  return (
    <article className="flex flex-col gap-4">
      {post.kind === "video" && <Embed post={post} />}
      <div>
        <p className="flex flex-wrap items-center gap-2 text-muted-foreground"><Tag>{POST_KINDS[post.kind]}</Tag>{showDate(post.date)}{post.source && `, ${post.source}`}</p>
        <Title className={full ? "mt-3 font-display text-[clamp(2.2rem,4.5vw,3.25rem)] leading-tight" : "mt-2 text-xl font-semibold leading-snug"}>
          {full ? post.title : <Link className="hover:underline hover:underline-offset-4" to={`/news/${post.id}`}>{post.title}</Link>}
        </Title>
        {post.body && <p className={full ? "mt-4 whitespace-pre-line text-lg" : "mt-2 line-clamp-4 whitespace-pre-line"}>{post.body}</p>}
      </div>
      {post.kind === "tweet" && <Embed post={post} />}
      {post.link && <a className="inline-flex min-h-11 items-center gap-2 self-start font-semibold underline underline-offset-4" href={post.link} target="_blank" rel="noreferrer">{post.kind === "news" ? "Read the original" : post.kind === "video" ? "Watch on YouTube" : "Open on X"}<ExternalLink className="h-4 w-4" aria-hidden /><span className="sr-only">: {post.title}</span></a>}
    </article>
  );
};
