export interface GamepadButtonLike {
  pressed: boolean;
  value?: number;
}

export interface GamepadLike {
  id: string;
  connected: boolean;
  axes: readonly number[];
  buttons: readonly GamepadButtonLike[];
}

export interface GamepadSample {
  connected: boolean;
  controllerName: string;
  moveX: number;
  moveY: number;
  lookX: number;
  lookY: number;
  leftTrigger: number;
  rightTrigger: number;
  sprint: boolean;
  justPressed: {
    confirm: boolean;
    cancel: boolean;
    toggleAudio: boolean;
    toggleMode: boolean;
    prevVista: boolean;
    nextVista: boolean;
    prevHotspot: boolean;
    nextHotspot: boolean;
    toggleHud: boolean;
  };
}

export const STICK_DEADZONE = 0.16;

/**
 * Applies smooth radial/axial deadzone and response curve to an analog stick axis [-1..1].
 */
export function applyStickDeadzone(raw: number, deadzone = STICK_DEADZONE): number {
  if (!Number.isFinite(raw)) return 0;
  const clamped = Math.max(-1, Math.min(1, raw));
  const abs = Math.abs(clamped);
  if (abs <= deadzone) return 0;
  const normalized = (abs - deadzone) / (1 - deadzone);
  const curved = Math.pow(normalized, 1.35);
  return clamped < 0 ? -curved : curved;
}

export function formatControllerLabel(rawId: string): string {
  const lower = rawId.toLowerCase();
  if (lower.includes('dualsense') || lower.includes('054c')) return 'PlayStation Controller';
  if (lower.includes('xbox') || lower.includes('xinput') || lower.includes('045e')) return 'Xbox Controller';
  if (lower.includes('pro controller') || lower.includes('057e')) return 'Switch Pro Controller';
  const cleaned = rawId.replace(/\s*\([^)]*\)/g, '').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 28) : 'Game Controller';
}

export function findPrimaryGamepad(gamepads: ArrayLike<GamepadLike | null | undefined>): GamepadLike | null {
  for (let i = 0; i < gamepads.length; i++) {
    const gp = gamepads[i];
    if (gp && gp.connected) {
      return gp;
    }
  }
  return null;
}

/**
 * Polls a single connected gamepad snapshot and outputs edge-triggered button actions
 * alongside deadzone-filtered dual-stick axes. Mutates `prevPressed` in-place for zero GC.
 */
export function sampleGamepadInput(gp: GamepadLike | null, prevPressed: boolean[]): GamepadSample {
  if (!gp || !gp.connected) {
    for (let i = 0; i < prevPressed.length; i++) {
      prevPressed[i] = false;
    }
    return {
      connected: false,
      controllerName: '',
      moveX: 0,
      moveY: 0,
      lookX: 0,
      lookY: 0,
      leftTrigger: 0,
      rightTrigger: 0,
      sprint: false,
      justPressed: {
        confirm: false,
        cancel: false,
        toggleAudio: false,
        toggleMode: false,
        prevVista: false,
        nextVista: false,
        prevHotspot: false,
        nextHotspot: false,
        toggleHud: false,
      },
    };
  }

  const isPressed = (idx: number): boolean => Boolean(gp.buttons[idx]?.pressed);
  const risingEdge = (idx: number): boolean => {
    const now = isPressed(idx);
    const prev = Boolean(prevPressed[idx]);
    return now && !prev;
  };

  const leftTrigger = Math.max(0, Math.min(1, gp.buttons[6]?.value ?? (isPressed(6) ? 1 : 0)));
  const rightTrigger = Math.max(0, Math.min(1, gp.buttons[7]?.value ?? (isPressed(7) ? 1 : 0)));

  const sample: GamepadSample = {
    connected: true,
    controllerName: formatControllerLabel(gp.id),
    moveX: applyStickDeadzone(gp.axes[0] ?? 0),
    moveY: -applyStickDeadzone(gp.axes[1] ?? 0),
    lookX: applyStickDeadzone(gp.axes[2] ?? 0),
    lookY: applyStickDeadzone(gp.axes[3] ?? 0),
    leftTrigger,
    rightTrigger,
    sprint: isPressed(10) || leftTrigger > 0.35 || rightTrigger > 0.35,
    justPressed: {
      confirm: risingEdge(0),
      cancel: risingEdge(1),
      toggleAudio: risingEdge(2),
      toggleMode: risingEdge(3),
      prevVista: risingEdge(4) || risingEdge(14),
      nextVista: risingEdge(5) || risingEdge(15),
      prevHotspot: risingEdge(12),
      nextHotspot: risingEdge(13),
      toggleHud: risingEdge(8) || risingEdge(9),
    },
  };

  const count = Math.max(prevPressed.length, gp.buttons.length);
  for (let i = 0; i < count; i++) {
    prevPressed[i] = isPressed(i);
  }

  return sample;
}
