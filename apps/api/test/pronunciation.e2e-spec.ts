import { describe, expect, it } from "vitest";
import { wordFeedback, wordStatus } from "../src/speaking/pronunciation/pronunciation-scoring";
import { validatePronunciationEnv } from "../src/speaking/pronunciation/pronunciation.env";

describe("pronunciation word status", () => {
  it("draws the ✓ / ⚠ / ✗ lines at 80 and 60", () => {
    expect(wordStatus(94, "None")).toBe("CORRECT");
    expect(wordStatus(80, "None")).toBe("CORRECT");
    expect(wordStatus(72, "None")).toBe("NEEDS_IMPROVEMENT");
    expect(wordStatus(60, "None")).toBe("NEEDS_IMPROVEMENT");
    expect(wordStatus(52, "Mispronunciation")).toBe("INCORRECT");
  });

  it("never calls a word the provider flagged as mispronounced correct", () => {
    expect(wordStatus(85, "Mispronunciation")).toBe("NEEDS_IMPROVEMENT");
  });
});

describe("pronunciation feedback", () => {
  it("names a sound only when the provider scored that phoneme low", () => {
    const feedback = wordFeedback("INCORRECT", [
      { phoneme: "r", score: 90 },
      { phoneme: "æ", score: 88 },
      { phoneme: "k", score: 41 },
      { phoneme: "s", score: 55 },
    ]);
    expect(feedback).toContain("/k/ (41/100)");
    expect(feedback).toContain("/s/ (55/100)");
    expect(feedback).not.toContain("/r/");
  });

  it("stays generic when there is no phoneme data", () => {
    expect(wordFeedback("NEEDS_IMPROVEMENT", [])).not.toMatch(/\//);
    expect(wordFeedback("CORRECT", [{ phoneme: "g", score: 30 }])).toBe("Phát âm rõ ràng.");
  });
});

describe("pronunciation configuration", () => {
  it("is simply off when no provider is named", () => {
    expect(validatePronunciationEnv({})).toEqual({ configured: false });
    expect(validatePronunciationEnv({ PRONUNCIATION_PROVIDER: " ", AZURE_SPEECH_KEY: "x" })).toEqual({ configured: false });
  });

  it("reads Azure settings and defaults the language to en-US", () => {
    const result = validatePronunciationEnv({ PRONUNCIATION_PROVIDER: "azure", AZURE_SPEECH_KEY: "k", AZURE_SPEECH_REGION: "southeastasia" });
    expect(result).toEqual({ configured: true, provider: "azure", azure: { key: "k", region: "southeastasia", language: "en-US" } });
  });

  it("fails loudly on a named provider with missing settings, without echoing the key", () => {
    expect(() => validatePronunciationEnv({ PRONUNCIATION_PROVIDER: "azure", AZURE_SPEECH_KEY: "secret-key-value" })).toThrow(
      /AZURE_SPEECH_REGION/,
    );
    try {
      validatePronunciationEnv({ PRONUNCIATION_PROVIDER: "azure", AZURE_SPEECH_KEY: "secret-key-value" });
    } catch (error) {
      expect((error as Error).message).not.toContain("secret-key-value");
    }
    expect(() => validatePronunciationEnv({ PRONUNCIATION_PROVIDER: "whisper" })).toThrow(/must be one of: azure/);
  });
});
