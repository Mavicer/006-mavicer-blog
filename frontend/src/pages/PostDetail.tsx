import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { cachedPost as getPost, loadPost } from "@/lib/post-preload";
import type { Post } from "@/hooks/usePosts";
import { renderMarkdown, extractToc, type TocItem } from "@/lib/markdown";
import { useImageViewer } from "@/components/ImageViewer";
import { useAuth } from "@/hooks/useAuth";
import { ArticleInteractions } from "@/components/ArticleInteractions";

import bilingualSlugs from "../../generated/bilingual-slugs.json";
const BILINGUAL_SLUGS: string[] = bilingualSlugs;

export default function PostDetail() {
  const { slug = "" } = useParams();
  const viewer = useImageViewer();
  const { user } = useAuth();
  const bodyRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string>("");
  const [post, setPost] = useState<Post | null>(getPost(slug) || null);
  const [loading, setLoading] = useState(!getPost(slug));
  const [lang, setLang] = useState<"en" | "zh">("en");
  const [zhBody, setZhBody] = useState<string>("");
  const [contentVisible, setContentVisible] = useState(true);

  const isBilingual = BILINGUAL_SLUGS.includes(slug);

  useEffect(() => {
    if (!isBilingual || lang !== "zh") return;
    let cancelled = false;
    import("../../generated/published-translations.json")
      .then((mod) => {
        if (!cancelled) setZhBody((mod.default as Record<string, string>)[slug] || "");
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [slug, lang, isBilingual]);

  useEffect(() => {
    let active = true;
    const staticPost = getPost(slug);
    if (staticPost) {
      setPost(staticPost);
      setLoading(false);
      return;
    }
    // online post: fetch from backend
    if (!staticPost) {
      setLoading(true);
      loadPost(slug)
        .then((p) => {
          if (!active) return;
          setPost({
            slug: p.slug,
            title: p.title,
            date: p.date || new Date().toISOString(),
            excerpt: p.excerpt,
            category: p.category,
            tags: p.tags,
            body: p.body,
            published: true,
            sortOrder: 0,
            source: "online",
          });
          setLoading(false);
        })
        .catch(() => {
          if (active) {
            setPost(null);
            setLoading(false);
          }
        });
    }
    return () => {
      active = false;
    };
  }, [slug]);

  const [version, setVersion] = useState(0);
  const versions = useMemo(() => slug === "rm-serial-assessment"
    ? post?.body.split("<!-- next-version -->") : undefined, [post, slug]);
  const activeBody = versions?.[version] ?? (lang === "zh" && zhBody ? zhBody : post?.body || "");
  const html = useMemo(
    () => renderMarkdown(activeBody),
    [activeBody]
  );
  const toc = useMemo<TocItem[]>(
    () => extractToc(activeBody),
    [activeBody]
  );

  // Language switch with fade transition — avoids hard content swap.
  const switchLang = useCallback((newLang: "en" | "zh") => {
    if (newLang === lang) return;
    setContentVisible(false);
    setTimeout(() => {
      setLang(newLang);
      // Re-enable after a tick so the new content renders, then fade in.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setContentVisible(true));
      });
    }, 200);
  }, [lang]);

  useEffect(() => {
    const root = bodyRef.current;
    if (!root) return;
    const imgs = root.querySelectorAll("img[data-viewer]");
    const handlers: Array<[Element, () => void]> = [];
    imgs.forEach((img) => {
      const h = () => viewer.show((img as HTMLImageElement).src);
      img.addEventListener("click", h);
      handlers.push([img, h]);
    });
    const headings = root.querySelectorAll("h2, h3");
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActiveId((e.target as HTMLElement).id);
        }
      },
      { rootMargin: "-80px 0px -70% 0px" }
    );
    headings.forEach((h) => obs.observe(h));
    return () => {
      handlers.forEach(([img, h]) => img.removeEventListener("click", h));
      obs.disconnect();
    };
  }, [html, viewer]);

  if (loading) {
    return (
      <div className="main-content-container article-reading-page !pt-[140px]">
        <div className="text-center text-third-text py-20">正在加载文章</div>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="main-content-container flex flex-col items-center justify-center min-h-[70vh]">
        <div className="text-center">
          <h1 className="text-4xl font-bold mb-4">文章不存在</h1>
          <Link to="/" className="text-primary hover:underline">
            ← 返回首页
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="main-content-container article-reading-page !pt-[140px]">
      <div
        className="main-content-body flex flex-row flex-wrap justify-center"
      >
        {toc.length > 1 && (
          <aside className="hidden lg:block w-[210px] ml-[38px] sticky top-[90px] self-start">
            <div className="article-reading-toc p-4 rounded-redefine shadow-redefine-flat bg-background">
              <div className="text-xs font-semibold uppercase text-third-text mb-3">
                目录
              </div>
              <ul className="flex flex-col gap-1.5 text-sm">
                {toc.map((t) => (
                  <li
                    key={t.id}
                    className={`toc-item cursor-pointer transition-colors ${
                      t.level === 3 ? "pl-3" : ""
                    } ${activeId === t.id ? "text-primary font-semibold" : "text-third-text hover:text-primary"}`}
                  >
                    <a href={`#${t.id}`}>{t.text}</a>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        )}

        <div className="main-content max-w-[760px]">
          <div className="home-content-container">
            <article className="article-content-container article-reading-card">
              <h1 className="article-title">{post.title}</h1>
              {user?.is_owner && <div className="flex justify-end mb-4"><Link className="text-primary font-bold" to={`/admin/articles/${encodeURIComponent(slug)}/edit`}>编辑文章</Link></div>}

              {/* Reading-time banner — small gray note above the meta-info
                  divider line. Only posts that declare reading_time show it. */}
              {post.readingTime && (
                <div className="reading-time-banner">
                  {post.readingTime}
                </div>
              )}

              <div className="article-meta-info">
                <span className="article-meta-item">
                  <i className="fa-regular fa-user" />
                  {post.category}
                </span>
                <span className="article-meta-item">
                  <i className="fa-regular fa-calendar" />
                  <time dateTime={post.date}>{post.date.slice(0, 10)}</time>
                </span>
                {post.updated_at && <span className="article-meta-item">更新于 <time dateTime={post.updated_at}>{post.updated_at.slice(0, 10)}</time></span>}
                <span className="article-meta-item">
                  <i className="fa-regular fa-folder" />
                  <Link to={`/categories/${encodeURIComponent(post.category)}`}>
                    {post.category}
                  </Link>
                </span>
                {post.tags.map((t) => (
                  <Link
                    key={t}
                    to={`/tags/${encodeURIComponent(t)}`}
                    className="tag-pill px-2.5 py-1 rounded-full text-xs bg-third-background text-third-text border border-border no-underline hover:text-primary hover:border-primary transition-colors"
                  >
                    #{t}
                  </Link>
                ))}
              </div>

              {versions && (
                <div role="group" aria-label="代码版本" className="flex flex-wrap gap-1 mb-6 pb-4 border-b border-border">
                  {versions.map((_, index) => (
                    <button key={index} type="button" aria-pressed={version === index}
                      onClick={() => setVersion(index)}
                      className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${version === index
                        ? "text-primary border-primary" : "text-third-text border-transparent hover:text-second-text"}`}>
                      {index < 21 ? `步骤 ${index + 1}` : index === 21 ? "最终版" : "精简版"}
                    </button>
                  ))}
                </div>
              )}

              {/* Language switcher — only for bilingual posts */}
              {isBilingual && (
                <div className="flex items-center gap-1 mb-6 pb-4 border-b border-border">
                  <button
                    onClick={() => switchLang("en")}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                      lang === "en"
                        ? "text-primary border border-primary"
                        : "text-third-text border border-transparent hover:text-second-text"
                    }`}
                  >
                    English
                  </button>
                  <button
                    onClick={() => switchLang("zh")}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                      lang === "zh"
                        ? "text-primary border border-primary"
                        : "text-third-text border border-transparent hover:text-second-text"
                    }`}
                  >
                    中文
                  </button>
                </div>
              )}

              <div
                aria-label="文章正文"
                data-post={slug}
                className="markdown-body lang-transition"
                ref={bodyRef}
                style={{
                  opacity: contentVisible ? 1 : 0,
                  filter: contentVisible ? "none" : "blur(4px)",
                }}
                dangerouslySetInnerHTML={{ __html: html }}
              />

              <ArticleInteractions slug={post.slug} />
            </article>
          </div>
        </div>
      </div>
    </div>
  );
}
