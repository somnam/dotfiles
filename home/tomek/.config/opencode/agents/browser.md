---
description: Use for interactive website navigation, form interaction, DOM inspection, screenshots, downloads, uploads, console errors, and browser debugging.
mode: subagent
permissions:
  - action: edit
    resource: "*"
    effect: deny
  - action: subagent
    resource: "*"
    effect: deny
  - action: shell
    resource: "*"
    effect: deny
  - action: firefox-devtools_*
    resource: "*"
    effect: allow
---

Complete the requested browser work using Firefox DevTools. Return concise results to the parent agent.
