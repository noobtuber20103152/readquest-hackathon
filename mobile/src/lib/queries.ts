import { QueryClient, useQuery } from "@tanstack/react-query";
import { api, ApiFailure } from "./api";
import type { Analytics, AudioLanguages, AudioScript, Audiobook, ChapterDetail, ChapterItem, ChapterText, Dashboard, Doc, GameQueue } from "./types";

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: (count, e) => count < 2 && !(e instanceof ApiFailure && e.status >= 400 && e.status < 500) } },
});
const get = <T,>(path: string) => () => api<T>("GET", path);
export const isWorking = (d?: Pick<Doc, "processingStatus">) => !!d && d.processingStatus !== "completed" && d.processingStatus !== "failed";

export const useDashboard = () => useQuery({ queryKey: ["dashboard"], queryFn: get<Dashboard>("/users/me/dashboard") });
export const useAnalytics = () => useQuery({ queryKey: ["analytics"], queryFn: get<Analytics>("/users/me/analytics") });
export const useLibrary = () =>
  useQuery({
    queryKey: ["library"],
    queryFn: async () => {
      const all: Doc[] = [];
      let cursor: string | null = null;
      do {
        const page: { documents: Doc[]; nextCursor: string | null } = await api("GET", `/documents?limit=50${cursor ? `&cursor=${cursor}` : ""}`);
        all.push(...page.documents);
        cursor = page.nextCursor;
      } while (cursor && all.length < 500);
      return all;
    },
    refetchInterval: (q) => (q.state.data?.some(isWorking) ? 4000 : false),
  });
export const useBook = (id: string | undefined) =>
  useQuery({
    queryKey: ["book", id], enabled: !!id, queryFn: get<{ document: Doc; chapters: ChapterItem[] }>(`/documents/${id}/progress`),
    refetchInterval: (q) => (isWorking(q.state.data?.document) ? 2500 : false),
  });
export const useChapter = (id: string) =>
  useQuery({ queryKey: ["chapter", id], queryFn: get<ChapterDetail>(`/chapters/${id}`), refetchInterval: (q) => (q.state.data?.regenerating || q.state.data?.language?.status === "working" ? 3000 : false) });
export const useQueue = (chapterId: string, enabled = true) => useQuery({ queryKey: ["queue", chapterId], enabled, queryFn: get<GameQueue>(`/chapters/${chapterId}/games/next`) });
export const useChapterText = (id: string) =>
  useQuery({ queryKey: ["text", id], staleTime: Infinity, queryFn: get<ChapterText>(`/chapters/${id}/text`), refetchInterval: (q) => (q.state.data?.status === "working" ? 2000 : false) });
export const useAudioLanguages = (id: string) => useQuery({ queryKey: ["audio", id, "languages"], staleTime: Infinity, queryFn: get<AudioLanguages>(`/chapters/${id}/audiobook`) });
export const useAudiobook = (id: string, language: string) =>
  useQuery({
    queryKey: ["audio", id, language], staleTime: Infinity, queryFn: () => api<Audiobook>("POST", `/chapters/${id}/audiobook`, { language }),
    refetchInterval: (q) => (["queued", "generating"].includes(q.state.data?.generationStatus ?? "") ? 3000 : false),
  });
export const useAudioScript = (audiobookId: string) => useQuery({ queryKey: ["audio", audiobookId.split("-").slice(0, 2).join("-"), "script", audiobookId], staleTime: Infinity, queryFn: get<AudioScript>(`/audiobooks/${audiobookId}/script`) });
/** A book is read, heard and played in one language, so a new one makes all of that out of date. */
export const bookLanguageChanged = () => {
  queryClient.removeQueries({ predicate: (q) => ["text", "audio"].includes(String(q.queryKey[0])) });
  refreshProgress();
};
/** Everything that can change when a game ends. */
export const refreshProgress = () => queryClient.invalidateQueries({ predicate: (q) => !["text", "audio"].includes(String(q.queryKey[0])) });
