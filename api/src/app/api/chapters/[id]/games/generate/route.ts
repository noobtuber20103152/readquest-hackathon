import { GAME_TYPES } from "@/lib/games/types";
import { route, spendDailyQuota } from "@/lib/http";
import { chapterRef } from "@/lib/paths";
import { enqueue } from "@/lib/services/jobs";
import { availableGames, chapterDetail, requireUnlocked } from "@/lib/services/progress";

export const maxDuration = 300;
/** Tries again to build any games this chapter is missing. */
export const POST = route<{ id: string }>(async ({ params, caller }) => {
  const { chapter } = await requireUnlocked(caller.uid, params.id);
  if (availableGames(chapter).length < GAME_TYPES.length && !chapter.regenerating) {
    await spendDailyQuota(caller.uid, "regenerate", 20);
    await chapterRef(caller.uid, params.id).update({ regenerating: true });
    await enqueue("games", caller.uid, params.id);
  }
  return chapterDetail(caller.uid, params.id);
});
