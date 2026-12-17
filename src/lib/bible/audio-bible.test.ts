import { describe, expect, it } from "vitest";
import {
  formatAudioTime,
  getAdjacentChapter,
  getNarratorDisplayName,
  getNextPlaybackRate,
  selectPreferredAudioTrack,
} from "./audio-bible";

describe("audio-bible helpers", () => {
  it("selects preferred narrator when available, otherwise defaults in priority order", () => {
    const links = {
      david: "https://audio.bible.helloao.org/api/BSB/JHN/1/audio/david.mp3",
      souer: "https://audio.bible.helloao.org/api/BSB/JHN/1/audio/souer.mp3",
      hays: "https://audio.bible.helloao.org/api/BSB/JHN/1/audio/hays.mp3",
    };

    const defaultPick = selectPreferredAudioTrack(links);
    expect(defaultPick?.narratorKey).toBe("hays");
    expect(defaultPick?.narratorLabel).toBe("Barry Hays");
    expect(defaultPick?.availableNarrators.map((n) => n.key)).toEqual([
      "hays",
      "souer",
      "david",
    ]);

    const preferredPick = selectPreferredAudioTrack(links, "souer");
    expect(preferredPick?.narratorKey).toBe("souer");
    expect(preferredPick?.narratorLabel).toBe("Bob Souer");
  });

  it("returns null when no valid audio links exist", () => {
    expect(selectPreferredAudioTrack(null)).toBeNull();
    expect(selectPreferredAudioTrack({})).toBeNull();
    expect(
      selectPreferredAudioTrack({ bad: "javascript:alert(1)" })
    ).toBeNull();
  });

  it("steps across chapters and book boundaries cleanly", () => {
    expect(getAdjacentChapter("John", 3, "next")).toEqual({
      book: "John",
      chapter: 4,
    });
    expect(getAdjacentChapter("Matthew", 28, "next")).toEqual({
      book: "Mark",
      chapter: 1,
    });
    expect(getAdjacentChapter("Mark", 1, "prev")).toEqual({
      book: "Matthew",
      chapter: 28,
    });
    expect(getAdjacentChapter("Genesis", 1, "prev")).toBeNull();
    expect(getAdjacentChapter("Revelation", 22, "next")).toBeNull();
  });

  it("formats audio timestamps cleanly including hours and invalid numbers", () => {
    expect(formatAudioTime(0)).toBe("0:00");
    expect(formatAudioTime(-5)).toBe("0:00");
    expect(formatAudioTime(Number.NaN)).toBe("0:00");
    expect(formatAudioTime(65)).toBe("1:05");
    expect(formatAudioTime(3661)).toBe("1:01:01");
  });

  it("cycles playback rates and formats unknown narrator names", () => {
    expect(getNextPlaybackRate(1)).toBe(1.25);
    expect(getNextPlaybackRate(2)).toBe(0.75);
    expect(getNarratorDisplayName("wordproject")).toBe("WordProject");
    expect(getNarratorDisplayName("sarah")).toBe("Sarah");
  });
});
