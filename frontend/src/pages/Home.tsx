import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { HomeBanner } from "@/sections/HomeBanner";
import { Sidebar } from "@/sections/Sidebar";
import { MobileProfileCard } from "@/components/MobileProfileCard";
import { ArticleCard } from "@/components/ArticleCard";
import { usePosts } from "@/hooks/usePosts";

export default function Home() {
  const { posts, loading } = usePosts();
  const [params] = useSearchParams();
  const pageCount = Math.max(1, Math.ceil(posts.length / 10));
  const requestedPage = Number(params.get("page"));
  const page = Number.isInteger(requestedPage) ? Math.max(1, Math.min(requestedPage, pageCount)) : 1;
  const { user } = useAuth();

  return (
    <>
      <HomeBanner />
      <div className="main-content-container home-main-content flex flex-col justify-between min-h-dvh">
        <div className="main-content-header" />
        <div
          className="main-content-body flex flex-row flex-wrap justify-center"
        >
          <Sidebar />
          <div className="main-content w-full md:w-auto">
            <div className="home-content-container">
              <MobileProfileCard />
              {user?.is_owner && <div className="flex justify-end px-7 py-4"><Link to="/admin/articles/new" className="px-4 py-2 rounded-md bg-primary text-white font-bold">发布文章</Link></div>}
              {loading ? (
                <p className="text-center py-10 text-third-text">正在读取文章列表</p>
              ) : posts.length === 0 ? (
                <p className="text-center py-10 text-third-text">暂无文章</p>
              ) : (
                <ul className="home-article-list list-none p-0 m-0">
                  {posts.slice((page - 1) * 10, page * 10).map((post) => (
                    <ArticleCard key={post.slug} post={post} />
                  ))}
                </ul>
              )}

              <div className="home-paginator px-7 py-5">
                <div className="paginator">
                  {Array.from({ length: pageCount }, (_, index) => index + 1).map(number =>
                    number === page
                      ? <span key={number} className="page-number current" aria-current="page">{number}</span>
                      : <Link key={number} className="page-number" to={number === 1 ? "/" : `/?page=${number}`}>{number}</Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
