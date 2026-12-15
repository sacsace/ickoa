"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, Flag } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { OwnEntry } from "@/components/ui/own-entry";
import { AdminConfirmDialog } from "@/components/admin/admin-confirm-dialog";
import { useAlert } from "@/components/providers/alert-provider";
import {
  createComment,
  toggleLike,
  createReport,
  deleteOwnPost,
  moderateComment,
} from "@/actions/community";
import { RichHtmlBody } from "@/components/ui/rich-html-body";

type PostData = {
  id: string;
  title: string;
  content: string;
  createdAt: Date;
  author: { id: string; name: string | null; image: string | null };
  board: { slug: string; name: string };
  comments: {
    id: string;
    content: string;
    parentId: string | null;
    createdAt: Date;
    author: { id: string; name: string | null; image: string | null };
  }[];
  attachments: { id: string; url: string; filename: string }[];
  _count: { likes: number };
};

export function PostDetailClient({
  post,
  currentUserId,
  manageAll = false,
  initialEditComment,
}: {
  post: PostData;
  currentUserId?: string | null;
  manageAll?: boolean;
  initialEditComment?: string;
}) {
  const router = useRouter();
  const alert = useAlert();
  const [comment, setComment] = useState("");
  const [replyToId, setReplyToId] = useState<string>();
  const commentInput = useRef<HTMLInputElement>(null);
  const commentAuthors = new Map(post.comments.map((item) => [item.id, item.author.name ?? "회원"]));
  const [likeCount, setLikeCount] = useState(post._count.likes);
  const [liked, setLiked] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editComment, setEditComment] = useState<string | null>(initialEditComment ?? null);
  const [removeComment, setRemoveComment] = useState<string | null>(null);

  function manageComment(id: string, change: { content: string } | { remove: true }) {
    startTransition(async () => {
      try {
        await moderateComment(id, change);
        setEditComment(null);
        if ("remove" in change && replyToId === id) setReplyToId(undefined);
        router.refresh();
      } catch {
        await alert({ title: "댓글 관리", message: "댓글을 변경하지 못했습니다. 권한과 입력 내용을 확인해 주세요.", variant: "error" });
      } finally {
        setRemoveComment(null);
      }
    });
  }
  const canManage =
    manageAll || (!!currentUserId && post.author.id === currentUserId);
  const isLoggedIn = !!currentUserId;
  const loginHref = `/login?callbackUrl=${encodeURIComponent(`/community/${post.board.slug}/${post.id}`)}`;

  function handleComment(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoggedIn) {
      router.push(loginHref);
      return;
    }
    startTransition(async () => {
      try {
        await createComment(post.id, comment, replyToId);
        setReplyToId(undefined);
        setComment("");
        router.refresh();
      } catch (error) {
        void alert({ title: "댓글을 등록하지 못했습니다.", message: error instanceof Error ? error.message : "다시 시도해 주세요.", variant: "error" });
      }
    });
  }

  function handleLike() {
    if (!isLoggedIn) {
      router.push(loginHref);
      return;
    }
    startTransition(async () => {
      try {
        const result = await toggleLike(post.id);
        setLiked(result.liked);
        setLikeCount((c) => (result.liked ? c + 1 : c - 1));
      } catch {
        router.push(loginHref);
      }
    });
  }

  function handleReport() {
    if (!isLoggedIn) {
      router.push(loginHref);
      return;
    }
    const reason = prompt("신고 사유를 입력하세요:");
    if (!reason) return;
    startTransition(async () => {
      try {
        await createReport(post.id, reason);
        await alert({
          title: "신고 접수",
          message: "신고가 접수되었습니다.",
          variant: "success",
        });
      } catch {
        router.push(loginHref);
      }
    });
  }

  return (
    <>
      <PageHeader title={post.title} backHref={`/community/${post.board.slug}`} />
      <div className="mx-auto max-w-[1356px] px-4 py-8 md:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-border bg-card px-4 py-3 text-sm">
          <div className="text-muted-foreground">
            <OwnEntry mine={currentUserId === post.author.id} />
            <span className="font-medium text-foreground">{post.author.name}</span>
            <span className="mx-2">·</span>
            <span>{post.createdAt.toLocaleDateString("ko-KR")}</span>
            <span className="mx-2">·</span>
            <span>{post.board.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLike}
              disabled={isPending}
              className={`flex items-center gap-1 px-2 py-1 transition-colors ${liked ? "text-brand" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Heart className={`h-4 w-4 ${liked ? "fill-brand" : ""}`} />
              {likeCount}
            </button>
            <button
              type="button"
              onClick={handleReport}
              className="flex items-center gap-1 px-2 py-1 text-muted-foreground hover:text-foreground"
            >
              <Flag className="h-4 w-4" />
              신고
            </button>
            {canManage ? (
              <>
                <Link href={`/community/${post.board.slug}/${post.id}/edit`}>
                  <Button type="button" variant="outline" size="sm">
                    수정
                  </Button>
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-red-200 text-red-600 hover:bg-red-50"
                  onClick={() => setDeleteOpen(true)}
                >
                  삭제
                </Button>
              </>
            ) : null}
          </div>
        </div>

        <div className="border border-border bg-card p-5 md:p-6">
          <RichHtmlBody content={post.content} />
          {post.attachments.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-border pt-4">
              {post.attachments.map((a) => (
                <a
                  key={a.id}
                  href={a.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-sm text-brand hover:underline"
                >
                  {a.filename}
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 flex justify-end">
          <Link href={`/community/${post.board.slug}`}>
            <Button type="button" variant="outline" size="sm">
              목록
            </Button>
          </Link>
        </div>

        <div className="mt-8">
          <h3 className="mb-3 text-sm font-bold">댓글 ({post.comments.length})</h3>
          <div className="space-y-2">
            {post.comments.map((c) => (
              <div id={`comment-${c.id}`} key={c.id} className="scroll-mt-20 border border-border bg-card p-4 target:border-brand">
                {c.parentId && commentAuthors.has(c.parentId) && <a className="text-xs text-brand underline" href={`#comment-${c.parentId}`}>{commentAuthors.get(c.parentId)}님에게 답글</a>}
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium"><OwnEntry mine={currentUserId === c.author.id} />{c.author.name}</p>
                  {(manageAll || currentUserId === c.author.id) && editComment !== c.id && (
                    <div className="flex gap-3 text-xs">
                      <button type="button" disabled={isPending} className="py-1 text-brand hover:underline" onClick={() => setEditComment(c.id)}>수정</button>
                      <button type="button" disabled={isPending} className="py-1 text-red-600 hover:underline" onClick={() => setRemoveComment(c.id)}>삭제</button>
                    </div>
                  )}
                </div>
                {(manageAll || currentUserId === c.author.id) && editComment === c.id ? (
                  <form className="mt-2" onSubmit={(e) => {
                    e.preventDefault();
                    const content = String(new FormData(e.currentTarget).get("content")).trim();
                    if (content) manageComment(c.id, { content });
                  }}>
                    <textarea name="content" aria-label="댓글 수정" className="w-full border border-border bg-background p-2 text-sm"
                      required rows={3} maxLength={3000} defaultValue={c.content} />
                    <div className="mt-1 flex justify-end gap-2">
                      <Button size="sm" type="button" variant="outline" disabled={isPending} onClick={() => setEditComment(null)}>취소</Button>
                      <Button size="sm" type="submit" disabled={isPending}>저장</Button>
                    </div>
                  </form>
                ) : <p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{c.content}</p>}
                <p className="mt-1 text-xs text-muted-foreground">
                  {c.createdAt.toLocaleDateString("ko-KR")}
                </p>
                {isLoggedIn && <button type="button" className="mt-2 text-sm text-brand underline" onClick={() => { setReplyToId(c.id); commentInput.current?.focus(); }}>답글</button>}
              </div>
            ))}
            {post.comments.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                등록된 댓글이 없습니다.
              </p>
            )}
          </div>

          {isLoggedIn ? (
            <form onSubmit={handleComment} className="mt-3 flex flex-wrap gap-2">
              {replyToId && <div className="flex w-full items-center gap-2 text-sm">
                <span>{commentAuthors.get(replyToId)}님에게 답글을 작성 중입니다.</span>
                <button type="button" className="text-brand underline" onClick={() => setReplyToId(undefined)}>취소</button>
              </div>}
              <input
                ref={commentInput}
                aria-label={replyToId ? "답글" : "댓글"}
                maxLength={3000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={replyToId ? "답글을 입력하세요" : "댓글을 입력하세요"}
                className="h-11 flex-1 border border-border bg-card px-4 text-sm outline-none focus:border-brand"
                required
              />
              <Button type="submit" size="sm" disabled={isPending}>
                등록
              </Button>
            </form>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-3 border border-border bg-muted/40 px-4 py-3 text-sm">
              <span className="text-muted-foreground">로그인 후 댓글을 작성할 수 있습니다.</span>
              <Link href={loginHref}>
                <Button type="button" size="sm" variant="outline">
                  로그인
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>

      <AdminConfirmDialog
        open={!!removeComment}
        title="댓글 삭제"
        description="이 댓글을 삭제할까요? 이 댓글에 달린 답글은 남습니다."
        destructive
        confirmLabel="삭제"
        loading={isPending}
        onConfirm={() => { if (removeComment) manageComment(removeComment, { remove: true }); }}
        onCancel={() => setRemoveComment(null)}
      />
      <AdminConfirmDialog
        open={deleteOpen}
        title="게시글 삭제"
        description={`「${post.title}」 게시글을 삭제합니다.`}
        confirmLabel="삭제"
        destructive
        loading={isPending}
        onConfirm={() => {
          startTransition(async () => {
            try {
              const result = await deleteOwnPost(post.id);
              setDeleteOpen(false);
              router.push(`/community/${result.boardSlug}`);
              router.refresh();
            } catch {
              setDeleteOpen(false);
              await alert({
                title: "삭제 실패",
                message: "삭제 권한이 없거나 로그인 상태가 아닙니다.",
                variant: "error",
              });
            }
          });
        }}
        onCancel={() => setDeleteOpen(false)}
      />
    </>
  );
}
