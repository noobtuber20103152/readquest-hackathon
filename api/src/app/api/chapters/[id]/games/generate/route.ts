import { GAME_TYPES } from "@/lib/games/types";
import { route, spendDailyQuota } from "@/lib/http";
import { chapterRef } from "@/lib/paths";
import { chapterDetail } from "@/lib/services/chapters";
import { enqueue } from "@/lib/services/jobs";
import { availableGames, requireUnlocked } from "@/lib/services/progress";
import { ensureTranslated } from "@/lib/services/translations";

export const maxDuration = 300;
/** Tries again to build any games this chapter is missing. */
export const POST = route<{ id: string }>(async ({ params, caller }) => {
  const { chapter } = await requireUnlocked(caller.uid, params.id);
  const { gameLanguage, translations } = chapter;
  // A translation can only have the games that the book itself has, so those come first.
  const own = availableGames({ games: chapter.games }).length;
  const newer = GAME_TYPES.some((t) => !chapter.games?.[t]);
  if (gameLanguage && !newer) {
    if (translations?.[gameLanguage]?.status === "failed" || availableGames(chapter).length < GAME_TYPES.length) await ensureTranslated(caller.uid, params.id, true);
  } else if (own < GAME_TYPES.length && !chapter.regenerating) {
    await spendDailyQuota(caller.uid, "regenerate", 20);
    await chapterRef(caller.uid, params.id).update({ regenerating: true });
    await enqueue("games", caller.uid, params.id);
  }
  return chapterDetail(caller.uid, params.id);
});
