"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Clock3,
  Flame,
  LogIn,
  Megaphone,
  Music2,
  Plus,
  Snowflake,
  Utensils,
} from "lucide-react";
import { useEffect, useState } from "react";
import { AnnouncementBanner } from "@/components/announcements/announcement-banner";
import { useAuth } from "@/components/auth/auth-provider";
import { SiteHeader } from "@/components/site-header";
import { VerifiedName } from "@/components/verified-name";
import { ListSkeleton, Skeleton } from "@/components/ui/skeleton";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { markdownToPlainText } from "@/lib/markdown";
import {
  formatPostDate,
  subscribeToPosts,
  type CommunityPost,
} from "@/lib/posts";

const ranges = ["1시간", "1일", "7일", "30일"];

function popularityScore(post: CommunityPost) {
  return post.likeCount * 5 + post.commentCount * 3 + post.viewCount;
}

type MealInfo = {
  date: string;
  menu: string[];
  calories: string | null;
};

type TimetableInfo = {
  date: string;
  grade: number;
  classNumber: number;
  periods: Array<{ period: number; subject: string }>;
};

export default function HomePage() {
  const [range, setRange] = useState("1시간");
  const [openedAt] = useState(() => Date.now());
  const { user, profile, loading, configured } = useAuth();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [postsLoaded, setPostsLoaded] = useState(false);
  const [postsError, setPostsError] = useState(false);
  const [meal, setMeal] = useState<MealInfo | null>();
  const [mealError, setMealError] = useState("");
  const [timetable, setTimetable] = useState<
    (TimetableInfo & { uid: string }) | null
  >(null);
  const [timetableError, setTimetableError] = useState<{
    uid: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!configured || !user) return;
    return subscribeToPosts(
      (items) => {
        setPosts(items);
        setPostsLoaded(true);
        setPostsError(false);
      },
      () => {
        setPostsLoaded(true);
        setPostsError(true);
      },
    );
  }, [configured, user]);

  useEffect(() => {
    let active = true;
    fetch("/api/school/meal")
      .then(async (response) => {
        const result = (await response.json().catch(() => ({}))) as {
          meal?: MealInfo | null;
          error?: string;
        };
        if (!response.ok) throw new Error(result.error);
        if (active) setMeal(result.meal ?? null);
      })
      .catch((caught) => {
        if (!active) return;
        setMeal(null);
        setMealError(
          caught instanceof Error && caught.message
            ? caught.message
            : "급식 정보를 불러오지 못했어요.",
        );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    authenticatedFetch(user, "/api/school/timetable")
      .then(async (response) => {
        const result = (await response.json().catch(() => ({}))) as {
          timetable?: TimetableInfo;
          error?: string;
        };
        if (!response.ok || !result.timetable)
          throw new Error(result.error || "시간표를 불러오지 못했어요.");
        if (active) {
          setTimetable({ ...result.timetable, uid: user.uid });
          setTimetableError(null);
        }
      })
      .catch((caught) => {
        if (!active) return;
        setTimetableError({
          uid: user.uid,
          message:
            caught instanceof Error && caught.message
              ? caught.message
              : "시간표를 불러오지 못했어요.",
        });
      });
    return () => {
      active = false;
    };
  }, [user]);

  const latestPosts = posts.slice(0, 5);
  const realtimePosts = [...posts]
    .sort(
      (left, right) =>
        popularityScore(right) - popularityScore(left),
    )
    .slice(0, 3);
  const rangeHours: Record<string, number> = {
    "1시간": 1,
    "1일": 24,
    "7일": 24 * 7,
    "30일": 24 * 30,
  };
  const cutoff = openedAt - rangeHours[range] * 60 * 60 * 1000;
  const hotPosts = [...posts]
    .filter((post) => !post.createdAt || post.createdAt.toMillis() >= cutoff)
    .sort(
      (left, right) =>
        popularityScore(right) - popularityScore(left),
    )
    .slice(0, 5);
  const councilPosts = posts
    .filter((post) => post.category === "학생회 공지")
    .slice(0, 3);
  const postsLoading = configured && (loading || Boolean(user && !postsLoaded));
  const loadingMessage = !configured
    ? "커뮤니티 연결 정보를 확인해 주세요."
    : postsError
      ? "게시물을 불러오지 못했어요. 잠시 후 다시 시도해 주세요."
      : !user
        ? "로그인하면 게시물을 확인할 수 있어요."
        : "등록된 게시물이 없어요.";
  return (
    <div className="min-h-screen max-w-full overflow-x-clip">
      <SiteHeader active="/" />
      <AnnouncementBanner />

      <section
        aria-labelledby="home-title"
        className="mx-auto max-w-6xl px-4 pt-6 sm:px-5 lg:pt-8"
      >
        <div
          className={`hero-card winter-banner page-enter rounded-[28px] px-6 py-8 text-white sm:px-9 lg:px-12 ${user ? "winter-banner-compact" : ""}`}
        >
          <div aria-hidden="true" className="winter-village" />
          <div aria-hidden="true" className="snowfall" />
          <div className="winter-text">
            <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.17em] text-[#ffdf97] uppercase sm:text-xs">
              <Snowflake size={17} />
              Merry Christmas
            </p>
            <h1
              id="home-title"
              className={`mt-3 font-bold leading-tight tracking-[-0.035em] ${user ? "text-2xl sm:text-4xl" : "text-[clamp(1.8rem,8.2vw,2.8rem)] md:text-[clamp(2.5rem,4.8vw,3.6rem)]"}`}
            >
              Dongpyeong<span className="text-[#ffdd88]">ON</span>
            </h1>
            {user ? (
              <Link
                href="/music"
                className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-white hover:underline"
              >
                <Music2 size={16} />
                점심 방송 신청곡 보내기
                <ArrowRight size={16} />
              </Link>
            ) : (
              <>
                <p className="mt-3 max-w-[30rem] break-keep text-sm leading-6 text-white/90 lg:text-base lg:leading-7">
                  동평중학교 친구들과 일상을 나눠요.{" "}
                  <br className="hidden md:block" />
                  급식과 시간표를 보고 점심 방송에 노래도 신청해요.
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3 sm:gap-5">
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--berry)] px-4 py-3 text-xs font-bold shadow-lg shadow-black/10 hover:scale-[1.02] hover:bg-[#b5273c] sm:px-5 sm:text-sm"
                  >
                    학교 계정으로 시작하기
                    <ArrowRight className="hidden sm:block" size={16} />
                  </Link>
                  <Link
                    href="/privacy"
                    className="text-xs font-semibold text-white/85 underline-offset-4 hover:underline sm:text-sm"
                  >
                    개인정보 처리방침
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <main className="page-enter mx-auto grid min-w-0 max-w-6xl gap-8 px-4 py-8 sm:px-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:py-10">
        <div className="min-w-0 space-y-10">
          <DashboardSection icon={<Activity size={25} />} title="실시간 인기글">
            <PostPanel
              posts={realtimePosts}
              emptyText={loadingMessage}
              className="min-h-[190px]"
              highlightCouncil
              loading={postsLoading}
            />
          </DashboardSection>

          <DashboardSection
            icon={<Flame size={24} className="text-[var(--berry)]" />}
            title="HOT 게시글"
            trailing={
              <div className="grid w-full grid-cols-4 rounded-xl bg-[#dcebee] p-1 sm:flex sm:w-auto">
                {ranges.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setRange(item)}
                    className={`rounded-[9px] px-2 py-2 text-xs font-medium sm:px-3 sm:py-1.5 ${range === item ? "bg-white text-[var(--foreground)] shadow-sm" : "text-[var(--muted)] hover:text-[var(--foreground)]"}`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            }
          >
            <PostPanel
              posts={hotPosts}
              emptyText={
                posts.length
                  ? `${range} 동안 인기 게시글이 없어요.`
                  : loadingMessage
              }
              className="min-h-[260px]"
              loading={postsLoading}
            />
          </DashboardSection>

          <DashboardSection
            icon={<Clock3 size={24} />}
            title="최신 게시글"
            trailing={
              <Link
                href="/community"
                className="text-sm font-medium text-[var(--primary)]"
              >
                전체 보기
              </Link>
            }
          >
            <div id="community" className="scroll-mt-28">
              <PostPanel
                posts={latestPosts}
                emptyText={loadingMessage}
                className="min-h-[180px]"
                highlightCouncil
                loading={postsLoading}
              />
            </div>
          </DashboardSection>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-[130px]">
          <SideCard
            icon={<Utensils size={22} />}
            title="오늘의 급식"
            badge="점심"
          >
            {meal === undefined ? (
              <SchoolCardSkeleton rows={4} />
            ) : mealError ? (
              <SchoolCardMessage text={mealError} />
            ) : meal ? (
              <div className="overflow-hidden rounded-2xl bg-[#f1f7f8]">
                <ul className="divide-y divide-black/[.05] px-4 py-2">
                  {meal.menu.map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-2 py-2.5 text-sm"
                    >
                      <span className="size-1.5 shrink-0 rounded-full bg-[#ff9500]" />
                      <span className="min-w-0 break-keep">{item}</span>
                    </li>
                  ))}
                </ul>
                {meal.calories && (
                  <p className="border-t border-black/[.06] px-4 py-2.5 text-right text-[11px] font-medium text-[var(--muted)]">
                    {meal.calories}
                  </p>
                )}
              </div>
            ) : (
              <SchoolCardMessage text="오늘은 등록된 점심 급식이 없어요." />
            )}
          </SideCard>
          <SideCard
            icon={<Clock3 size={22} />}
            title="오늘 시간표"
            badge={
              profile?.grade && profile.classNumber
                ? `${profile.grade}학년 ${profile.classNumber}반`
                : undefined
            }
          >
            {!user ? (
              <div className="grid min-h-[150px] place-items-center rounded-2xl bg-[#f1f7f8] p-5 text-center">
                <div>
                  <p className="text-sm leading-6 text-[var(--muted)]">
                    우리 반 시간표를 확인하려면
                    <br />
                    먼저 로그인해 주세요.
                  </p>
                  <Link
                    href="/login"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-teal-800/15 hover:scale-[1.03]"
                  >
                    <LogIn size={15} />
                    로그인하기
                  </Link>
                </div>
              </div>
            ) : timetableError?.uid === user.uid ? (
              <SchoolCardMessage text={timetableError.message} />
            ) : timetable?.uid !== user.uid ? (
              <SchoolCardSkeleton rows={6} />
            ) : timetable.periods.length ? (
              <ol className="divide-y divide-black/[.05] overflow-hidden rounded-2xl bg-[#f1f7f8] px-3 py-1">
                {timetable.periods.map((item) => (
                  <li
                    key={item.period}
                    className="flex items-center gap-3 px-1 py-2.5"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-xs font-bold text-[var(--primary)] shadow-sm">
                      {item.period}
                    </span>
                    <strong className="min-w-0 break-keep text-sm">
                      {item.subject}
                    </strong>
                  </li>
                ))}
              </ol>
            ) : (
              <SchoolCardMessage text="오늘은 등록된 시간표가 없어요." />
            )}
          </SideCard>
          <SideCard icon={<Megaphone size={22} />} title="학교/학생회 공지">
            {councilPosts.length ? (
              <div className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-[#f1f7f8]">
                {councilPosts.map((post) => (
                  <Link
                    key={post.id}
                    href={`/post/${post.id}`}
                    className="block px-4 py-3.5 hover:bg-black/[.03]"
                  >
                    <strong className="block truncate text-sm">
                      {post.title}
                    </strong>
                    <span className="mt-1 block text-xs text-[var(--muted)]">
                      {formatPostDate(post.createdAt)}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="grid min-h-[130px] place-items-center rounded-2xl bg-[#f1f7f8] p-5 text-center text-sm text-[var(--muted)]">
                {loadingMessage}
              </div>
            )}
          </SideCard>
        </aside>
      </main>

      <Link
        href="/post/new"
        aria-label="새 게시물 작성"
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-5 z-[60] grid size-14 place-items-center rounded-full bg-[var(--berry)] text-white shadow-xl shadow-rose-900/20 transition hover:scale-105 hover:bg-[#b5273c] md:bottom-7 md:right-7"
      >
        <Plus size={27} strokeWidth={2.5} />
      </Link>
    </div>
  );
}

function DashboardSection({
  icon,
  title,
  trailing,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  trailing?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-4 flex min-h-10 flex-wrap items-center gap-2">
        <span className="text-[var(--primary)]">{icon}</span>
        <h2 className="text-2xl font-bold tracking-[-0.03em]">{title}</h2>
        {trailing && (
          <div className="w-full max-w-full sm:ml-auto sm:w-auto">
            {trailing}
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

function EmptyPanel({
  text,
  action,
  href,
  className = "",
}: {
  text: string;
  action?: string;
  href?: string;
  className?: string;
}) {
  return (
    <div
      className={`ios-card grid place-items-center p-8 text-center ${className}`}
    >
      <div>
        <p className="text-sm text-[var(--muted)]">{text}</p>
        {action && href && (
          <Link
            href={href}
            className="mt-3 inline-block text-sm font-semibold text-[var(--primary)] hover:opacity-70"
          >
            {action} →
          </Link>
        )}
      </div>
    </div>
  );
}

function PostPanel({
  posts,
  emptyText,
  className = "",
  highlightCouncil = false,
  loading = false,
}: {
  posts: CommunityPost[];
  emptyText: string;
  className?: string;
  highlightCouncil?: boolean;
  loading?: boolean;
}) {
  if (loading)
    return (
      <div className={`ios-card overflow-hidden ${className}`}>
        <ListSkeleton rows={3} />
      </div>
    );
  if (!posts.length)
    return (
      <EmptyPanel
        className={className}
        text={emptyText}
        action="게시물 작성하기"
        href="/post/new"
      />
    );
  return (
    <div
      className={`ios-card divide-y divide-[var(--border)] overflow-hidden ${className}`}
    >
      {posts.map((post) => {
        const emphasized = highlightCouncil && post.category === "학생회 공지";
        return (
          <Link
            key={post.id}
            href={`/post/${post.id}`}
            className={`group relative block px-5 py-4 sm:px-6 ${emphasized ? "bg-gradient-to-r from-[#fff3df] via-[#fffaf1] to-white hover:from-[#ffedcc]" : "hover:bg-[#f8f8fa]"}`}
          >
            {emphasized && (
              <span className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-[#ff9500]" />
            )}
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 font-semibold ${emphasized ? "bg-white/90 text-[#d97706] shadow-sm" : "bg-[#f2f2f7]"}`}
              >
                {emphasized && <Megaphone size={12} />}
                {post.category}
              </span>
              <VerifiedName name={post.authorNickname} userId={post.authorId} />
              <span>·</span>
              <time>{formatPostDate(post.createdAt)}</time>
            </div>
            <h3
              className={`mt-2 truncate font-bold ${emphasized ? "text-[#7c4a03] group-hover:text-[#b86200]" : "group-hover:text-[var(--primary)]"}`}
            >
              {post.title}
            </h3>
            <p className="mt-1 line-clamp-1 text-sm text-[var(--muted)]">
              {markdownToPlainText(post.content)}
            </p>
            <p className="mt-2 text-xs text-[var(--muted)]">
              조회 {post.viewCount} · 좋아요 {post.likeCount} · 댓글{" "}
              {post.commentCount}
            </p>
          </Link>
        );
      })}
    </div>
  );
}

function SideCard({
  icon,
  title,
  badge,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="ios-card stagger-item p-5">
      <div className="mb-5 flex items-center gap-2">
        <span className="text-[var(--primary)]">{icon}</span>
        <h2 className="text-xl font-bold tracking-[-0.025em]">{title}</h2>
        {badge && (
          <span className="ml-auto rounded-lg border border-black/8 bg-white px-3 py-1.5 text-xs font-semibold shadow-sm">
            {badge}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function SchoolCardMessage({ text }: { text: string }) {
  return (
    <div className="grid min-h-[150px] place-items-center rounded-2xl bg-[#f1f7f8] p-5 text-center text-sm leading-6 text-[var(--muted)]">
      <p className="break-keep">{text}</p>
    </div>
  );
}

function SchoolCardSkeleton({ rows }: { rows: number }) {
  return (
    <div
      role="status"
      aria-label="학교 정보 로딩 중"
      className="space-y-3 rounded-2xl bg-[#f1f7f8] p-4"
    >
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3 py-1">
          <Skeleton className="size-7 shrink-0 rounded-full bg-white" />
          <Skeleton
            className={`h-4 rounded-full ${index % 3 === 2 ? "w-2/3" : "w-4/5"}`}
          />
        </div>
      ))}
      <span className="sr-only">학교 정보를 불러오는 중입니다.</span>
    </div>
  );
}
