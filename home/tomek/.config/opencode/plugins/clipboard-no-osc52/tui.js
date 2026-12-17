import { Plugin } from "@opencode/plugin/tui"

export default Plugin.define({
  id: "local.clipboard-no-osc52",
  setup({ renderer }) {
    if (typeof renderer?.copyToClipboardOSC52 !== "function") return

    const original = renderer.copyToClipboardOSC52
    const isRemote = () =>
      Boolean(process.env.SSH_CONNECTION || process.env.SSH_TTY) || renderer.capabilities?.remote === true

    renderer.copyToClipboardOSC52 = function (...args) {
      return isRemote() ? original.apply(this, args) : false
    }

    return () => {
      renderer.copyToClipboardOSC52 = original
    }
  },
})
