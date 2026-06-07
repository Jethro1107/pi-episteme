# Episteme-UI

Premium terminal UI theme for pi - transforms the vanilla experience into a low-noise, native-IDE-like interface.

## Features

### Phase 1: Foundation & Global Tokens
- **Deep charcoal palette**: `#101010` base, `#161616` for user messages
- **Accent colors**: Teal (`#5F9EA0`), Mauve (`#B08CBA`), Ochre (`#D4A373`)
- **Muted foregrounds**: `#666666` for dim, `#4A4A4A` for faint
- **Auto-installs theme file** at `~/.pi/agent/themes/episteme.json`

### Phase 2: Working Indicator
- **Pulsing ring animation**: `○ → ◉ → ● → ◉ → ○` (750ms cycle, 150ms per frame)
- **Thematic text pool**: "Leaving smoke trails...", "Charting the void...", etc.
- **Random selection** on each tool execution start

### Phase 3: Thought Block Evolution (Timeline)
- **Git log-style rendering**: Connected nodes using Unicode box-drawing
- **Node state machine**:
  - Start of thought: `○` (hollow circle)
  - Continuation: `│` (vertical pipe)
  - Conclusion: `└─` (corner joint)
- **Italic styling** with dim color

### Phase 4: Message Rendering (Role Separation)
- **User messages**: `▎` left border (teal) + `#161616` background tint
- **Assistant messages**: Clean, transparent, left-aligned
- **System messages**: Faint italic styling

### Phase 5.1: Custom Input Bar
- **Prompt symbol**: `❯` (white when idle, dimmed when thinking)
- **Right-aligned pills**:
  - `Model: [name]`
  - `Thinking: [LOW/MED/HIGH]`
  - `Context: [27k/1M]`
- **Dynamic updates** via footer data

### Phase 5.2: Footer (Grounding Status Bar)
- **Left-aligned**: CWD (truncated to 30% of screen)
- **Right-aligned**: Git branch + status (`M:2 U:0 A:1`)
- **Background polling** every 3 seconds

### Phase 6: Tool Microcards
- **Compact single-line** tool display
- **Color-coded by type**:
  - Sage (`#8F9E7B`): Read/Search/LS
  - Mauve (`#B08CBA`): Write/Edit
  - Ochre (`#D4A373`): Bash/Execute
- **Truncated paths** (40 char max)
- **Meta info**: lines, time

## Architecture

```
extensions/episteme-ui/
├── index.ts              # Entry point, registers hooks
├── theme/
│   └── tokens.ts         # Color tokens + ANSI helpers
├── components/
│   ├── working-indicator.ts   # Pulsing ring animation
│   ├── thought-timeline.ts    # Git log style thoughts
│   ├── message-renderer.ts     # User/assistant separation
│   ├── input-bar.ts           # Custom editor bar
│   ├── footer.ts              # Status bar with git
│   └── tool-microcard.ts      # Compact tool display
└── utils/
    ├── git.ts            # Git branch/status polling
    └── text.ts           # Truncation helpers
```

## API Hooks Used

| Hook | Purpose |
|------|---------|
| `pi.registerWorkingIndicator()` | Custom animation + text |
| `pi.registerMessageRenderer()` | Thought blocks, role styling |
| `pi.registerToolRenderer()` | Compact microcard display |
| `pi.setEditorComponent()` | Custom input bar |
| `pi.setFooter()` | Status bar with git info |
| `pi.onFooterDataUpdate()` | Context/model updates |

## Configuration

No manual configuration needed. The extension:
1. Creates `~/.pi/agent/themes/episteme.json` on first load
2. Inherits terminal font settings (Nerd Fonts recommended)
3. Polls git info every 3 seconds

### Font Recommendation

For best rendering, use a Nerd Font in your terminal emulator:
- JetBrains Mono Nerd Font
- Maple Mono
- Fira Code

This ensures Unicode box-drawing, circles, and icons render correctly.

## Co-existence

Episteme-ui is a "skin" layer that modifies default rendering, not an overlay. It coexists with `source-manager`:
- No UI conflicts
- Loads after source-manager
- Overrides default message/tool rendering
- Source-manager overlays remain unaffected

## Status

- [x] Phase 1: Theme tokens + auto-install
- [x] Phase 2: Working indicator animation
- [x] Phase 3: Thought block timeline
- [x] Phase 4: Message role separation
- [x] Phase 5.1: Custom input bar
- [x] Phase 5.2: Footer status bar
- [x] Phase 6: Tool microcards
- [ ] Integration testing
- [ ] Theme file refinement