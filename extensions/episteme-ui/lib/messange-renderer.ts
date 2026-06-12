import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Box, Text } from "@earendil-works/pi-tui";

const ITALIC = "\x1b[3m";
const ITALIC_OFF = "\x1b[23m";

export default function (pi: ExtensionAPI) {
  /**
   * ASSISTANT MESSAGE RENDERER
   * Applies git-log timeline motif to ALL assistant messages.
   * Uses 'dim' token + italic for internal monologue aesthetic.
   */
  pi.registerMessageRenderer("assistant", (message, _opts, theme) => {
    const content = String(message.content ?? "");
    if (!content) return undefined;

    const rawLines = content.split("\n");
    const timelineLines: string[] = [];

    for (let i = 0; i < rawLines.length; i++) {
      const node = i === 0 ? "○" : "│";
      // Apply dim + italic per-line (ANSI-safe: styles don't carry across lines)
      const styledLine = theme.fg(
        "dim",
        `${node}  ${ITALIC}${rawLines[i]}${ITALIC_OFF}`
      );
      timelineLines.push(styledLine);
    }

    // Box + Text handles word-wrapping and width compliance internally
    const box = new Box(1, 0);
    box.addChild(new Text(timelineLines.join("\n"), 0, 0));
    return box;
  });

  /**
   * USER MESSAGE RENDERER
   * Colored left vertical bar with userMessageBg background.
   */
  pi.registerMessageRenderer("user", (message, _opts, theme) => {
    const content = String(message.content ?? "");
    if (!content) return undefined;

    const rawLines = content.split("\n");
    const borderedLines = rawLines.map((line) => {
      const bar = theme.fg("accent", "▎");
      const text = theme.fg("userMessageText", line);
      return `${bar}  ${text}`;
    });

    const box = new Box(0, 0, (t) => theme.bg("userMessageBg", t));
    box.addChild(new Text(borderedLines.join("\n"), 1, 0));
    return box;
  });
}