import { describe, expect, it } from "vitest";
import {
  formatFriendLiveProgress,
  formatTeammateSynergy,
  matchFriendToTeammate,
  reconcileWatchedFriends,
} from "../src/features/squad/friendLive";
import type { TeammateRecord } from "../src/services/bridge";
import type { FriendLiveStatus } from "../src/types/domain";

const NOW = 1_734_240_000_000;

describe("friendLive helpers", () => {
  it("computes elapsed minutes and mode-specific ending-soon thresholds", () => {
    expect(
      formatFriendLiveProgress(
        {
          gameStatus: "championSelect",
          queueLabel: "单双排",
          gameQueueType: "RANKED_SOLO_5x5",
          startedAtMs: NOW - 2 * 60_000,
        },
        NOW,
      ),
    ).toEqual({
      elapsedMinutes: null,
      phaseText: "选人中 · 刚开",
      endingSoon: false,
    });

    // ARAM >= 15 min -> 快结束了
    expect(
      formatFriendLiveProgress(
        {
          gameStatus: "inGame",
          queueLabel: "大乱斗",
          gameQueueType: "ARAM",
          startedAtMs: NOW - 16 * 60_000,
        },
        NOW,
      ),
    ).toEqual({
      elapsedMinutes: 16,
      phaseText: "已开 16 分",
      endingSoon: true,
      badgeText: "快结束了",
    });

    // Ranked < 25 min -> not ending soon yet
    expect(
      formatFriendLiveProgress(
        {
          gameStatus: "inGame",
          queueLabel: "单双排",
          gameQueueType: "RANKED_SOLO_5x5",
          startedAtMs: NOW - 18 * 60_000,
        },
        NOW,
      ),
    ).toEqual({
      elapsedMinutes: 18,
      phaseText: "已开 18 分",
      endingSoon: false,
      badgeText: undefined,
    });

    // Ranked >= 25 min -> 快结束了
    expect(
      formatFriendLiveProgress(
        {
          gameStatus: "inGame",
          queueLabel: "单双排",
          gameQueueType: "RANKED_SOLO_5x5",
          startedAtMs: NOW - 27 * 60_000,
        },
        NOW,
      ),
    ).toEqual({
      elapsedMinutes: 27,
      phaseText: "已开 27 分",
      endingSoon: true,
      badgeText: "快结束了",
    });

    // Stale (>5h) timestamp safely ignored
    expect(
      formatFriendLiveProgress(
        {
          gameStatus: "inGame",
          queueLabel: "单双排",
          gameQueueType: "RANKED_SOLO_5x5",
          startedAtMs: NOW - 500 * 60_000,
        },
        NOW,
      ).phaseText,
    ).toBe("对局中");
  });

  it("matches friends against teammate records by puuid first and formats synergy", () => {
    const rows: TeammateRecord[] = [
      {
        puuid: "p-1",
        displayName: "卡卡#1234",
        encounters: 10,
        wins: 6,
        decided: 9,
        completed: 9,
        lastSeen: "2026-12-14T12:00:00Z",
        championId: 103,
      },
      {
        puuid: "p-2",
        displayName: "小明#0001",
        encounters: 3,
        wins: 0,
        decided: 0,
        completed: 0,
        lastSeen: "2026-12-13T12:00:00Z",
        championId: 64,
      },
    ];

    const byPuuid = matchFriendToTeammate({ puuid: "p-1", name: "改名后的卡卡" }, rows);
    expect(byPuuid?.displayName).toBe("卡卡#1234");
    expect(formatTeammateSynergy(byPuuid!)).toBe("曾同队 9 场 · 6 胜 (67%)");

    const byBaseName = matchFriendToTeammate({ puuid: "unknown", name: "小明" }, rows);
    expect(byBaseName?.puuid).toBe("p-2");
    expect(formatTeammateSynergy(byBaseName!)).toBe("曾同队过 3 次");
  });

  it("reconciles watched friends without false alerts when disconnected", () => {
    const watched = {
      "p-1": { puuid: "p-1", name: "卡卡", queueLabel: "单双排", watchedAt: NOW },
      "p-2": { puuid: "p-2", name: "离线兄", queueLabel: "大乱斗", watchedAt: NOW },
    };

    const disconnected = reconcileWatchedFriends(watched, [], false);
    expect(disconnected.finishedFriends).toHaveLength(0);
    expect(Object.keys(disconnected.nextWatched)).toEqual(["p-1", "p-2"]);

    const live: FriendLiveStatus[] = [
      {
        puuid: "p-1",
        name: "卡卡",
        availability: "chat",
        gameStatus: "outOfGame",
        queueLabel: "",
        rankLabel: "黄金 II",
        isObservable: false,
      },
    ];

    const res = reconcileWatchedFriends(watched, live, true);
    expect(res.finishedFriends).toHaveLength(1);
    expect(res.finishedFriends[0].puuid).toBe("p-1");
    expect(res.offlineFriends).toHaveLength(1);
    expect(res.offlineFriends[0].puuid).toBe("p-2");
    expect(res.nextWatched).toEqual({});
  });
});
