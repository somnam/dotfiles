/** @jsxImportSource @opentui/solid */
// Popup-only port of the which-key panel from anomalyco/opencode#59932 (head bacbd11).
// Uses only the public TUI plugin API; the dock and pending-preview modes are intentionally omitted.
import { Plugin, usePlugin } from "@opencode/plugin/tui"
import { TextAttributes } from "@opentui/core"
import { useTerminalDimensions } from "@opentui/solid"
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js"

const commands = {
  toggle: "which-key.toggle",
  previousGroup: "which-key.group.previous",
  nextGroup: "which-key.group.next",
  scrollUp: "which-key.scroll.up",
  scrollDown: "which-key.scroll.down",
  pageUp: "which-key.page.up",
  pageDown: "which-key.page.down",
  home: "which-key.home",
  end: "which-key.end",
} as const

const PANEL_GROUP = "Which-key"
const MIN_COLUMN_WIDTH = 34
const MAX_COLUMNS = 4
const COLUMN_GAP = 2
const POPUP_MAX_WIDTH = 88

type ActiveKey = ReturnType<Plugin.Context["keymap"]["active"]>[number]

type Entry = {
  key: string
  label: string
  group: string
  continues: boolean
}

type Row =
  | { kind: "gap" }
  | { kind: "header"; label: string; count: number }
  | { kind: "entries"; cells: (Entry | undefined)[] }

const ZERO_WIDTH = [
  [0x0300, 0x036f],
  [0x200b, 0x200f],
  [0xfe00, 0xfe0f],
] as const

const DOUBLE_WIDTH = [
  [0x1100, 0x115f],
  [0x2329, 0x232a],
  [0x2e80, 0x303e],
  [0x3040, 0xa4cf],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe10, 0xfe19],
  [0xfe30, 0xfe6f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
  [0x1f300, 0x1f64f],
  [0x1f900, 0x1f9ff],
  [0x20000, 0x3fffd],
] as const

function within(cp: number, ranges: readonly (readonly [number, number])[]) {
  return ranges.some(([start, end]) => cp >= start && cp <= end)
}

function charWidth(cp: number) {
  if (cp === 0 || within(cp, ZERO_WIDTH)) return 0
  return within(cp, DOUBLE_WIDTH) ? 2 : 1
}

function stringWidth(text: string) {
  let width = 0
  for (const char of text) width += charWidth(char.codePointAt(0) ?? 0)
  return width
}

function truncateWidth(text: string, max: number) {
  if (max <= 0) return ""
  if (stringWidth(text) <= max) return text
  let result = ""
  let width = 0
  for (const char of text) {
    const next = charWidth(char.codePointAt(0) ?? 0)
    if (width + next > max - 1) break
    result += char
    width += next
  }
  return `${result}…`
}

function toEntries(active: readonly ActiveKey[]) {
  return active
    .filter((item) => item.group !== PANEL_GROUP)
    .map((item) => ({
      key: item.key,
      label: item.title ?? item.description ?? (item.continues ? "More shortcuts" : "Unknown command"),
      group: item.group ?? (item.continues ? "Sequences" : "Other"),
      continues: item.continues,
    }))
}

function toGroups(entries: readonly Entry[]) {
  const grouped = entries.reduce((result, entry) => {
    const items = result.get(entry.group)
    if (items) items.push(entry)
    else result.set(entry.group, [entry])
    return result
  }, new Map<string, Entry[]>())
  return [...grouped]
    .map(([label, items]) => ({
      label,
      entries: items.toSorted(
        (a, b) =>
          Number(b.continues) - Number(a.continues) || a.label.localeCompare(b.label) || a.key.localeCompare(b.key),
      ),
    }))
    .toSorted((a, b) => a.label.localeCompare(b.label))
}

function createWhichKeyState(context: Plugin.Context) {
  const dimensions = useTerminalDimensions()
  const [pinned, setPinned] = createSignal(false)
  const [raw, setRaw] = createSignal(0)
  const [entries, setEntries] = createSignal<Entry[]>([])
  const [selected, setSelected] = createSignal<string | null>(null)
  const groups = createMemo(() => toGroups(entries()))
  const contentWidth = createMemo(() => Math.max(20, Math.min(POPUP_MAX_WIDTH, dimensions().width - 4)) - 4)
  const columns = createMemo(() =>
    Math.max(1, Math.min(MAX_COLUMNS, Math.floor((contentWidth() + COLUMN_GAP) / (MIN_COLUMN_WIDTH + COLUMN_GAP)))),
  )
  const columnWidth = createMemo(() =>
    Math.max(1, Math.floor((contentWidth() - (columns() - 1) * COLUMN_GAP) / columns())),
  )
  const rows = createMemo<Row[]>(() => {
    const result: Row[] = []
    for (const group of groups()) {
      if (result.length > 0) result.push({ kind: "gap" })
      result.push({ kind: "header", label: group.label, count: group.entries.length })
      for (let index = 0; index < group.entries.length; index += columns()) {
        result.push({ kind: "entries", cells: group.entries.slice(index, index + columns()) })
      }
    }
    return result
  })
  const contentRows = createMemo(() => {
    const budget = Math.max(1, dimensions().height - 7)
    const limit = Math.max(3, Math.min(Math.floor(dimensions().height * 0.55), budget))
    const list = rows()
    let count = Math.max(1, Math.min(list.length, limit))
    // Do not end the viewport on a section header or the gap before one.
    while (count < list.length && count < budget) {
      const last = list[count - 1]
      if (last?.kind !== "header" && last?.kind !== "gap") break
      count += 1
    }
    return count
  })
  const maxOffset = createMemo(() => Math.max(0, rows().length - contentRows()))
  // Keep the requested offset and clamp it for display, so a shrinking list can never leave it out of range.
  const offset = createMemo(() => Math.max(0, Math.min(raw(), maxOffset())))
  const shown = createMemo(() => rows().slice(offset(), offset() + contentRows()))
  const visibleSection = createMemo(() => {
    const list = rows()
    for (let index = Math.min(offset(), list.length - 1); index >= 0; index--) {
      const row = list[index]
      if (row?.kind === "header") return row.label
    }
    return groups()[0]?.label
  })
  const activeSection = createMemo(() => selected() ?? visibleSection())
  const shortcut = (id: string) => context.keymap.shortcuts(id)[0] ?? ""
  const scroll = (amount: number) => {
    setSelected(null)
    setRaw(offset() + amount)
  }
  const jumpTo = (label: string) => {
    const index = rows().findIndex((row) => row.kind === "header" && row.label === label)
    if (index < 0) return
    setSelected(label)
    setRaw(index)
  }
  const moveGroup = (amount: number) => {
    const list = groups()
    if (!list.length) return
    const index = Math.max(0, list.findIndex((group) => group.label === activeSection()))
    jumpTo(list[(index + amount + list.length) % list.length]?.label ?? "")
  }

  const panel = [
    [commands.previousGroup, "Previous shortcut group", () => moveGroup(-1)],
    [commands.nextGroup, "Next shortcut group", () => moveGroup(1)],
    [commands.scrollUp, "Scroll shortcuts up", () => scroll(-1)],
    [commands.scrollDown, "Scroll shortcuts down", () => scroll(1)],
    [commands.pageUp, "Page shortcuts up", () => scroll(-contentRows())],
    [commands.pageDown, "Page shortcuts down", () => scroll(contentRows())],
    [commands.home, "First shortcut", () => {
      setSelected(null)
      setRaw(0)
    }],
    [commands.end, "Last shortcut", () => {
      setSelected(null)
      setRaw(maxOffset())
    }],
  ] as const

  const state = {
    pinned,
    entries,
    groups,
    contentWidth,
    columns,
    columnWidth,
    contentRows,
    shown,
    maxOffset,
    activeSection,
    shortcut,
    jumpTo,
    accent: context.theme.text.action?.primary?.base ?? context.theme.text.base,
    base: context.theme.text.base,
    muted: context.theme.text.muted,
    card: context.theme.background?.raised?.high,
    selectedForeground: context.theme.text.action?.primary?.focused ?? context.theme.text.base,
    selectedBackground: context.theme.background?.action?.primary?.focused,
  }

  const reset = () => {
    setPinned(false)
    setEntries([])
    setSelected(null)
    setRaw(0)
  }

  const close = () => {
    reset()
    context.ui.dialog.clear()
  }

  const open = () => {
    setEntries(toEntries(context.keymap.active()))
    setRaw(0)
    setSelected(null)
    setPinned(true)
    context.ui.dialog.show(
      () => <Popup state={state} />,
      reset,
    )
    context.ui.dialog.set({ size: "large", centered: true })
  }

  context.keymap.layer(() => ({
    mode: "global",
    priority: 900,
    commands: [
      {
        id: commands.toggle,
        bind: false,
        title: "Toggle keyboard shortcuts",
        description: "Toggle the which-key panel",
        group: "System",
        palette: true,
        run: () => (pinned() ? close() : open()),
      },
    ],
    bindings: [commands.toggle],
  }))

  context.keymap.layer(() => ({
    mode: "global",
    priority: 1000,
    enabled: pinned(),
    commands: panel.map(([id, title, run]) => ({ id, bind: false, title, group: PANEL_GROUP, run })),
    bindings: panel.map(([id]) => id),
  }))

  createEffect(() => {
    context.keymap.pending()
    setSelected(null)
    setRaw(0)
  })

  return state
}

type State = ReturnType<typeof createWhichKeyState>

function Tabs(props: { state: State }) {
  const state = props.state
  const sectionIndex = () => Math.max(0, state.groups().findIndex((group) => group.label === state.activeSection()))
  const tabsFit = () => {
    const list = state.groups()
    // label + 2 cells of padding per tab, 1-cell gaps between; the scroll hint adds 2 cells and 2 gaps
    const width = list.reduce((total, group) => total + stringWidth(group.label) + 2, 0) + Math.max(0, list.length - 1)
    return state.contentWidth() >= width + (state.maxOffset() > 0 ? 4 : 0)
  }
  return (
    <Show
      when={state.contentWidth() >= 64 && tabsFit()}
      fallback={
        <box height={1} width="100%" flexShrink={0} flexDirection="row" gap={2}>
          <text fg={state.accent} attributes={TextAttributes.BOLD} wrapMode="none">
            {"‹ "}
            {state.activeSection() ?? "No bindings"}
            {" ›"}
          </text>
          <text fg={state.muted} wrapMode="none">
            {state.groups().length ? `${sectionIndex() + 1}/${state.groups().length}` : ""}
          </text>
        </box>
      }
    >
      <box height={1} width="100%" flexShrink={0} flexDirection="row" gap={1}>
        <For each={state.groups()}>
          {(group) => {
            const selected = () => state.activeSection() === group.label
            return (
              <box
                height={1}
                flexShrink={0}
                paddingLeft={1}
                paddingRight={1}
                backgroundColor={selected() ? state.selectedBackground : undefined}
                onMouseDown={() => state.jumpTo(group.label)}
              >
                <text
                  fg={selected() ? state.selectedForeground : state.muted}
                  attributes={selected() ? TextAttributes.BOLD : undefined}
                  wrapMode="none"
                >
                  {group.label}
                </text>
              </box>
            )
          }}
        </For>
        <Show when={state.maxOffset() > 0}>
          <box flexGrow={1} />
          <text fg={state.accent} wrapMode="none" flexShrink={0}>
            ↑↓
          </text>
        </Show>
      </box>
    </Show>
  )
}

function Popup(props: { state: State }) {
  const state = props.state
  const left = () => {
    const keys = [commands.previousGroup, commands.nextGroup].map((id) => state.shortcut(id)).filter((key) => key !== "")
    return keys.length ? `${keys.join(" / ")} sections` : ""
  }
  const right = () => {
    const key = state.shortcut(commands.toggle)
    return key ? `${key} close` : ""
  }
  const columns = createMemo(() => Array.from({ length: state.columns() }, (_, index) => index))
  return (
    <box width="100%" flexDirection="column">
      <box height={1} width="100%" flexShrink={0} flexDirection="row" justifyContent="space-between" gap={2}>
        <text fg={state.base} attributes={TextAttributes.BOLD} wrapMode="none">
          {state.contentWidth() >= 30 ? "Keyboard shortcuts" : "Shortcuts"}
        </text>
        <Show when={state.contentWidth() >= 52}>
          <text fg={state.muted} wrapMode="none">
            {state.entries().length} shortcuts
          </text>
        </Show>
      </box>
      <box height={1} flexShrink={0} />
      <Tabs state={state} />
      <box height={1} flexShrink={0} />
      <box height={state.contentRows()} width="100%" flexShrink={0} flexDirection="column">
        <Show when={state.entries().length > 0} fallback={<text fg={state.muted}>No reachable bindings</text>}>
          <For each={state.shown()}>
            {(row) => {
              if (row.kind === "gap") return <box height={1} width="100%" flexShrink={0} />
              if (row.kind === "header")
                return (
                  <box height={1} width="100%" flexShrink={0} flexDirection="row" gap={1} paddingLeft={1}>
                    <text fg={state.accent} attributes={TextAttributes.BOLD} wrapMode="none">
                      {row.label}
                    </text>
                    <text fg={state.muted} wrapMode="none">
                      {row.count}
                    </text>
                  </box>
                )
              return (
                <box height={1} width="100%" flexShrink={0} flexDirection="row" gap={COLUMN_GAP}>
                  <For each={columns()}>
                    {(column) => (
                      <Show
                        when={row.cells[column]}
                        fallback={<box height={1} width={state.columnWidth()} flexShrink={0} />}
                      >
                        {(entry) => (
                          <box
                            height={1}
                            width={state.columnWidth()}
                            minWidth={0}
                            flexShrink={0}
                            paddingLeft={1}
                            paddingRight={1}
                            flexDirection="row"
                            justifyContent="space-between"
                            gap={1}
                            backgroundColor={state.card}
                          >
                            <text
                              fg={entry().continues ? state.accent : state.muted}
                              wrapMode="none"
                              flexGrow={1}
                              minWidth={0}
                            >
                              {truncateWidth(
                                entry().label,
                                Math.max(0, state.columnWidth() - 3 - stringWidth(entry().key)),
                              )}
                            </text>
                            <text fg={state.base} attributes={TextAttributes.BOLD} wrapMode="none" flexShrink={0}>
                              {entry().key}
                            </text>
                          </box>
                        )}
                      </Show>
                    )}
                  </For>
                </box>
              )
            }}
          </For>
        </Show>
      </box>
      <box height={1} flexShrink={0} />
      <box height={1} width="100%" flexShrink={0} flexDirection="row" justifyContent="space-between" gap={2}>
        <Show when={left() !== "" && state.contentWidth() >= stringWidth(left()) + stringWidth(right()) + 4}>
          <text fg={state.muted} wrapMode="none">
            {left()}
          </text>
        </Show>
        <box flexGrow={1} />
        <text fg={state.muted} wrapMode="none" flexShrink={0}>
          {right()}
        </text>
      </box>
    </box>
  )
}

function WhichKey() {
  const context = usePlugin()
  const state = createWhichKeyState(context)

  onCleanup(() => {
    if (state.pinned()) context.ui.dialog.clear()
  })

  return null
}

export default Plugin.define({
  id: "local.which-key",
  setup(context) {
    return context.ui.slot({
      append: "app",
      render: () => <WhichKey />,
    })
  },
})
