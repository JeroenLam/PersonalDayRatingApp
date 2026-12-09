import { afterEach, describe, expect, it } from 'vitest';
import {
  applyDisplay,
  getLayoutChoice,
  getSizeChoice,
  isPhone,
  resolveLayout,
  resolveZoom,
  setLayoutChoice,
  setSizeChoice,
  type DeviceInfo,
} from '../src/lib/display';

const UA = {
  pixel: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  androidTablet: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
  desktop: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
};
const device = (userAgent: string, extra: Partial<DeviceInfo> = {}): DeviceInfo => ({
  userAgent,
  coarsePointer: false,
  screenShortSide: 1080,
  ...extra,
});

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.layout;
  document.documentElement.style.removeProperty('--app-zoom');
});

describe('isPhone', () => {
  it('detects phones by user agent or the browser hint', () => {
    expect(isPhone(device(UA.pixel))).toBe(true);
    expect(isPhone(device(UA.iphone))).toBe(true);
    expect(isPhone(device(UA.desktop, { mobileHint: true }))).toBe(true);
  });

  it('does not treat tablets or computers as phones', () => {
    expect(isPhone(device(UA.ipad, { coarsePointer: true, screenShortSide: 820 }))).toBe(false);
    expect(isPhone(device(UA.androidTablet, { coarsePointer: true, screenShortSide: 800 }))).toBe(false);
    expect(isPhone(device(UA.desktop))).toBe(false);
  });

  it('spots a phone in "desktop site" mode by its small touch screen', () => {
    expect(isPhone(device(UA.desktop, { coarsePointer: true, screenShortSide: 412 }))).toBe(true);
    expect(isPhone(device(UA.desktop, { coarsePointer: false, screenShortSide: 412 }))).toBe(false);
  });
});

describe('resolveLayout and resolveZoom', () => {
  it('uses the chosen layout, or detects it', () => {
    expect(resolveLayout('phone', device(UA.desktop))).toBe('phone');
    expect(resolveLayout('standard', device(UA.pixel))).toBe('standard');
    expect(resolveLayout('auto', device(UA.pixel))).toBe('phone');
    expect(resolveLayout('auto', device(UA.desktop))).toBe('standard');
  });

  it('keeps 100% in the standard layout and fits phones to about a phone width', () => {
    expect(resolveZoom('auto', 'standard', 1400)).toBe(1);
    expect(resolveZoom('auto', 'phone', 390)).toBe(1.1); // at least 110%
    expect(resolveZoom('auto', 'phone', 600)).toBe(1.45); // 600 / 420, in steps of 5%
    expect(resolveZoom('auto', 'phone', 1000)).toBe(1.6); // at most 160%
    expect(resolveZoom('130', 'standard', 1400)).toBe(1.3);
    expect(resolveZoom('100', 'phone', 900)).toBe(1);
  });
});

describe('choices', () => {
  it('stores choices per device and applies them to the page', () => {
    expect(getLayoutChoice()).toBe('auto');
    expect(getSizeChoice()).toBe('auto');

    let state = setLayoutChoice('phone');
    expect(state.layout).toBe('phone');
    expect(document.documentElement.dataset.layout).toBe('phone');

    state = setSizeChoice('150');
    expect(state.zoom).toBe(1.5);
    expect(document.documentElement.style.getPropertyValue('--app-zoom')).toBe('1.5');

    setSizeChoice('100');
    expect(document.documentElement.style.getPropertyValue('--app-zoom')).toBe('');
    // "auto" is the default, so it is not stored.
    setLayoutChoice('auto');
    expect(localStorage.getItem('diary:layout')).toBeNull();
    expect(getSizeChoice()).toBe('100');
  });

  it('ignores unknown stored values', () => {
    localStorage.setItem('diary:layout', 'tablet');
    localStorage.setItem('diary:size', '999');
    expect(getLayoutChoice()).toBe('auto');
    expect(getSizeChoice()).toBe('auto');
    expect(applyDisplay().layout).toBe('standard'); // jsdom is not a phone
  });
});
