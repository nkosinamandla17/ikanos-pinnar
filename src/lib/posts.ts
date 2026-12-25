export type PostKind = "news" | "video" | "tweet";
export const POST_KINDS: Record<PostKind, string> = { news: "News", video: "Video", tweet: "Post from X" };

export interface Post {
  id: string;
  kind: PostKind;
  title: string;
  body: string;
  /** The original story, a YouTube video or a post on X. Our own updates may have none. */
  link: string;
  /** Who published the original */
  source: string;
  date: string;
  published: boolean;
}

const url = (link: string) => { try { const u = new URL(link); return u.protocol === "https:" ? u : null; } catch { return null; } };
const host = (u: URL) => u.hostname.replace(/^(www|m|mobile)\./, "");

/** Only an id is taken from a pasted link, so nothing else from it reaches the page */
export const youtubeId = (link: string) => {
  const u = url(link);
  if (!u) return null;
  const id = host(u) === "youtu.be" ? u.pathname.slice(1) : host(u) === "youtube.com" ? u.searchParams.get("v") ?? /^\/(?:shorts|live|embed)\/([^/]+)/.exec(u.pathname)?.[1] : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
};
export const tweetId = (link: string) => {
  const u = url(link);
  return u && ["x.com", "twitter.com"].includes(host(u)) ? /^\/\w+\/status\/(\d{1,20})/.exec(u.pathname)?.[1] ?? null : null;
};

/** What is wrong with a link, or null when it can be used */
export const linkProblem = (kind: PostKind, link: string) =>
  kind === "video" ? (youtubeId(link) ? null : "Paste a link to one YouTube video.")
    : kind === "tweet" ? (tweetId(link) ? null : "Paste a link to one post on X. It looks like x.com/name/status/123.")
      : !link || url(link) ? null : "The link has to start with https://";

export const newestFirst = (posts: Post[]) => [...posts].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
