/**
 * Per-device display settings: which layout to use and how large to draw the
 * app. Stored in this browser only, so a phone and a computer can differ.
 *
 * - Layout "phone" always uses one column and the bottom navigation bar,
 *   whatever width the browser reports. Phones that report a wide screen
 *   (large or foldable phones, landscape, "desktop site" mode, a small display
 *   zoom) would otherwise get the desktop layout at desktop sizes.
 * - Size scales the whole app (CSS `zoom`). "auto" on a phone enlarges it so the
 *   page is about as wide as a regular phone screen, and at least 110%.
 */

export type LayoutChoice = 'auto' | 'phone' | 'standard';
export type SizeChoice = 'auto' | '100' | '115' | '130' | '150';
export type Layout = 'phone' | 'standard';

export const LAYOUT_CHOICES: LayoutChoice[] = ['auto', 'phone', 'standard'];
export const SIZE_CHOICES: SizeChoice[] = ['auto', '100', '115', '130', '150'];

const LAYOUT_KEY = 'diary:layout';
const SIZE_KEY = 'diary:size';

/** The width, in CSS pixels at 100%, that "auto" size aims for on a phone. */
export const PHONE_TARGET_WIDTH = 420;
export const PHONE_MIN_ZOOM = 1.1;
export const PHONE_MAX_ZOOM = 1.6;

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return allowed.includes(v as T) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: string, isDefault: boolean): void {
  try {
    if (isDefault) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage may be unavailable (private mode); the choice then lasts for this visit.
  }
}

export const getLayoutChoice = (): LayoutChoice => read(LAYOUT_KEY, LAYOUT_CHOICES, 'auto');
export const getSizeChoice = (): SizeChoice => read(SIZE_KEY, SIZE_CHOICES, 'auto');

export interface DeviceInfo {
  userAgent: string;
  /** `navigator.userAgentData.mobile`, where the browser offers it. */
  mobileHint?: boolean;
  /** Whether the main pointer is a finger (`pointer: coarse`). */
  coarsePointer: boolean;
  /** The shorter side of the screen in CSS pixels. */
  screenShortSide: number;
}

function currentDevice(): DeviceInfo {
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  return {
    userAgent: nav.userAgent,
    mobileHint: nav.userAgentData?.mobile,
    coarsePointer: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
    screenShortSide: Math.min(screen.width, screen.height),
  };
}

/** True for phones (not tablets or computers). */
export function isPhone(device: DeviceInfo = currentDevice()): boolean {
  if (device.mobileHint === true) return true;
  // Tablets get the standard layout; iPads also say "Mobile" in their user agent.
  if (/iPad|Tablet|PlayBook|Silk/i.test(device.userAgent)) return false;
  if (/iPhone|iPod|Windows Phone|Android.+Mobile|Mobile.+Firefox|Mobi/i.test(device.userAgent)) return true;
  // "Desktop site" mode hides the phone in the user agent; a touch screen with a
  // small short side still gives it away (tablets are 600px and up).
  return device.coarsePointer && device.screenShortSide > 0 && device.screenShortSide < 600;
}

export function resolveLayout(choice: LayoutChoice, device?: DeviceInfo): Layout {
  if (choice !== 'auto') return choice;
  return isPhone(device) ? 'phone' : 'standard';
}

/** The zoom factor for a size choice; `viewportWidth` is the browser window width in CSS pixels. */
export function resolveZoom(size: SizeChoice, layout: Layout, viewportWidth: number): number {
  if (size !== 'auto') return Number(size) / 100;
  if (layout !== 'phone') return 1;
  const fit = viewportWidth / PHONE_TARGET_WIDTH;
  return Math.round(Math.min(PHONE_MAX_ZOOM, Math.max(PHONE_MIN_ZOOM, fit)) * 20) / 20;
}

export interface DisplayState {
  layout: Layout;
  zoom: number;
  detectedPhone: boolean;
}

/** Apply the saved choices to the page: `data-layout` and the `--app-zoom` variable on <html>. */
export function applyDisplay(): DisplayState {
  const root = document.documentElement;
  const detectedPhone = isPhone();
  const layout = resolveLayout(getLayoutChoice());
  const zoom = resolveZoom(getSizeChoice(), layout, window.innerWidth);
  root.dataset.layout = layout;
  if (zoom === 1) root.style.removeProperty('--app-zoom');
  else root.style.setProperty('--app-zoom', String(zoom));
  return { layout, zoom, detectedPhone };
}

export function setLayoutChoice(choice: LayoutChoice): DisplayState {
  write(LAYOUT_KEY, choice, choice === 'auto');
  return applyDisplay();
}

export function setSizeChoice(choice: SizeChoice): DisplayState {
  write(SIZE_KEY, choice, choice === 'auto');
  return applyDisplay();
}

/** Apply now, and again when the window size or orientation changes (for "auto" size). */
export function startDisplay(): void {
  applyDisplay();
  let frame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => applyDisplay());
  });
}
