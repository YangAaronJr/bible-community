import { describe, expect, it } from "vitest";
import {
  buildCircleUpdates,
  type BuildCircleUpdatesInput,
} from "@/lib/circle/circle-updates";

const NOW = new Date("2026-12-10T18:00:00.000Z").getTime();
const hoursAgo = (h: number) =>
  new Date(NOW - h * 60 * 60 * 1000).toISOString();
const daysAgo = (d: number) =>
  new Date(NOW - d * 24 * 60 * 60 * 1000).toISOString();

function baseInput(
  overrides: Partial<BuildCircleUpdatesInput> = {}
): BuildCircleUpdatesInput {
  return {
    currentUserId: "me",
    memberNames: new Map([
      ["me", "Aaron Yang"],
      ["hannah", "Hannah Lin"],
      ["david", "David Kim"],
      ["maya", "Maya Chen"],
    ]),
    prayers: [],
    prayerUpdates: [],
    prayedIds: new Set(),
    verseNotes: [],
    chatMessages: [],
    docs: [],
    nowMs: NOW,
    ...overrides,
  };
}

describe("buildCircleUpdates", () => {
  it("includes the current user's own activity labeled 'You' and excludes items older than 7 days", () => {
    const items = buildCircleUpdates(
      baseInput({
        prayers: [
          {
            id: "p-mine",
            user_id: "me",
            content: "My own prayer",
            is_answered: false,
            expires_at: null,
            created_at: hoursAgo(1),
          },
          {
            id: "p-old",
            user_id: "hannah",
            content: "Old prayer",
            is_answered: false,
            expires_at: null,
            created_at: daysAgo(8),
          },
          {
            id: "p-valid",
            user_id: "hannah",
            content: "Pray for mom",
            is_answered: false,
            expires_at: null,
            created_at: hoursAgo(2),
          },
        ],
        chatMessages: [
          {
            id: "m-mine",
            sender_id: "me",
            parent_id: null,
            content: "Hello",
            image_url: null,
            created_at: hoursAgo(0.5),
          },
        ],
        docs: [
          {
            id: "d-mine",
            title: "My Notes",
            updated_by: "me",
            updated_at: hoursAgo(1.5),
          },
        ],
      })
    );

    expect(items).toHaveLength(4);
    expect(items[0]).toMatchObject({ kind: "chat", latestSenderName: "You" });
    expect(items[1]).toMatchObject({
      kind: "prayer",
      prayerId: "p-mine",
      authorName: "You",
    });
    expect(items[2]).toMatchObject({
      kind: "doc",
      docId: "d-mine",
      authorName: "You",
    });
    expect(items[3]).toMatchObject({
      kind: "prayer",
      prayerId: "p-valid",
      authorName: "Hannah",
    });
  });

  it("collapses multiple top-level Group Chat messages into one summary card and ignores thread replies", () => {
    const items = buildCircleUpdates(
      baseInput({
        chatMessages: [
          {
            id: "m-reply",
            sender_id: "maya",
            parent_id: "m1",
            content: "Thread reply should be ignored",
            image_url: null,
            created_at: hoursAgo(0.5),
          },
          {
            id: "m1",
            sender_id: "hannah",
            parent_id: null,
            content: "First message",
            image_url: null,
            created_at: hoursAgo(3),
          },
          {
            id: "m2",
            sender_id: "david",
            parent_id: null,
            content: "Latest top-level message",
            image_url: null,
            created_at: hoursAgo(1),
          },
        ],
      })
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: "chat",
      latestSenderName: "David",
      otherParticipantCount: 1,
      messageCount: 2,
      snippet: "Latest top-level message",
    });
  });

  it("surfaces recent prayer updates & answered prayers and skips expired or stale answered prayers", () => {
    const items = buildCircleUpdates(
      baseInput({
        prayers: [
          {
            id: "p-old-updated",
            user_id: "hannah",
            content: "Original request",
            is_answered: false,
            expires_at: null,
            created_at: daysAgo(12),
          },
          {
            id: "p-answered-stale",
            user_id: "david",
            content: "Answered long ago",
            is_answered: true,
            expires_at: null,
            created_at: daysAgo(15),
          },
          {
            id: "p-answered-recent",
            user_id: "david",
            content: "Job interview",
            is_answered: true,
            expires_at: null,
            created_at: daysAgo(10),
          },
          {
            id: "p-expired",
            user_id: "maya",
            content: "Expired",
            is_answered: false,
            expires_at: hoursAgo(1),
            created_at: hoursAgo(4),
          },
        ],
        prayerUpdates: [
          {
            prayer_id: "p-old-updated",
            user_id: "hannah",
            kind: "update",
            content: "Surgery went well!",
            created_at: hoursAgo(1),
          },
          {
            prayer_id: "p-answered-recent",
            user_id: "david",
            kind: "answered",
            content: "Got the job!",
            created_at: hoursAgo(2),
          },
        ],
        prayedIds: new Set(["p-old-updated"]),
      })
    );

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      kind: "prayer",
      prayerId: "p-old-updated",
      content: "Surgery went well!",
      isUpdate: true,
      isAnswered: false,
      praying: true,
    });
    expect(items[1]).toMatchObject({
      kind: "prayer",
      prayerId: "p-answered-recent",
      content: "Got the job!",
      isUpdate: false,
      isAnswered: true,
    });
  });

  it("sorts mixed update types newest-first and caps at 12 items", () => {
    const notes = Array.from({ length: 14 }, (_, idx) => ({
      id: `n-${idx}`,
      user_id: "david",
      book: "John",
      chapter: 14,
      verse_start: idx + 1,
      verse_end: idx + 1,
      content: `Reflection ${idx}`,
      created_at: hoursAgo(idx + 1),
    }));

    const items = buildCircleUpdates(
      baseInput({
        verseNotes: notes,
        docs: [
          {
            id: "doc-1",
            title: "John 14 Notes",
            updated_by: "hannah",
            updated_at: hoursAgo(0.25),
          },
        ],
      })
    );

    expect(items).toHaveLength(12);
    expect(items[0]).toMatchObject({ kind: "doc", title: "John 14 Notes" });
    expect(items[1]).toMatchObject({ kind: "reflection", id: "reflection-n-0" });
  });

  it("omits the Group Chat card when includeChat is false (already read)", () => {
    const items = buildCircleUpdates(
      baseInput({
        includeChat: false,
        chatMessages: [
          {
            id: "m1",
            sender_id: "hannah",
            parent_id: null,
            content: "Already read message",
            image_url: null,
            created_at: hoursAgo(1),
          },
        ],
      })
    );

    expect(items).toHaveLength(0);
  });
});
