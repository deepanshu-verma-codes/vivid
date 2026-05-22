# Product Decisions

## Goal
To create a screen recorder that feels natively integrated into the modern web ecosystem, removing the friction often associated with desktop recording software or clunky extensions.

## UX Philosophy

### 1. Zero Configuration Start
The default popup is engineered to get out of the user's way. 
- A large, prominent **Start Recording** button anchors the UI.
- Sane defaults (Screen + Mic enabled) mean 90% of use cases require exactly one click.
- The UI uses subtle glassmorphism and motion transitions to feel inherently premium.

### 2. The Unobtrusive Toolbar
During a recording, users need context (time elapsed) and control (pause/stop) without breaking their flow.
- The toolbar is injected as a draggable floating pill at the bottom of the screen.
- Using **Framer Motion**, it glides smoothly when dragged.
- A pulsing recording indicator serves as a visual heartbeat.
- It can be minimized to a tiny pill to save screen space, or expanded to show Mic and Camera toggles.

### 3. Immediate Value Dashboard
After a recording stops, the user is immediately dropped into the Dashboard.
- No "Processing..." spinners. Because the video chunks were saved progressively, the video is instantly ready for playback.
- A dark-themed, Bento-style grid displays recordings with a cinematic video player modal.
- Downloading and deleting are frictionless 1-click actions.

### 4. Differentiators from Loom
While Loom is excellent, it often relies on cloud uploads before a user can even preview what they recorded. SnapStream provides a completely local, instantaneous feedback loop. For highly confidential or quick throwaway recordings, SnapStream entirely bypasses the need for an account, cloud storage quotas, or upload waiting times.
