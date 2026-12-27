---
title: Plugins and renderers
description: Install packages and edit constructor parameters.
---

Open **Plugins** from Design or the puzzle icon in the Code project pane. Choose ManimGX or CE to browse that environment. Select a package to read its release description before installing. Kinet retrieves public metadata from PyPI without a key. Images may load from third-party hosts. Installation downloads compatible wheels and dependencies. Only install plugins you trust.

Choose **ManimGX** or **Manim CE** beside the preview button to switch renderers. In Plugins, **Active renderer** identifies the current environment. **Use for renders** switches to the environment you are browsing. The gear menu lets you choose a custom Python interpreter. GX and CE have separate installations. For example, use CE for Slides. GX supports Chemistry 2D diagrams with plain labels. OpenGL-specific classes and styled formulas require CE. Voiceover services may require additional tools, credentials or paid accounts.

Under **Installed**, use the power button to disable or enable a managed plugin for subsequent renders. Disabling keeps its files and dependencies. **Remove** rebuilds the remaining environment and can require network access. Older standalone wheels have a **Repair** action to resolve their dependencies. Custom Python environments are managed through pip and do not offer per-plugin switches.

### Designing a Python plugin scene

Select the file and scene in Code, then open **Design**. Kinet reads numeric and hex color literals in the Python scene and groups the available controls by constructor or function. Changes to existing values update the source as you type. Press Escape to restore the starting value. Press Enter to commit an optional duration. Use **Run preview** to render or enable **Live** for automatic previews. A previous render may stay visible until the new one is ready.

For ManimML, expand the network or layer names to change spacing, map counts, filter sizes or node counts. **Play → Run time (s)** overrides the duration of the entire animation. Leave it on Auto to use the plugin timing. This view edits Python arguments directly. In Design, select plugin objects in **Objects** or on the artboard. Design captures named objects automatically using the selected renderer. If you require confirmation before running Python, use **Render objects** to approve capture. Turn **Motion paths** on to record changes at the playhead or off to adjust every pose. Add shapes and text with the toolbar. Kinet stores these layers in the scene and uses the existing animation clock.

While capture runs, the artboard shows a draft or the last image. Refresh objects when you change imported assets. Captures include visible pixels inside the frame. Use **Render** to check animation, lighting, connections and other dynamic effects. Plugin-controlled playback can override object updaters. Edit dynamically created layers and plugin structure in Code.
