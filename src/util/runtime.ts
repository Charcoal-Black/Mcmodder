let m_isMac: boolean | undefined;
let m_isMobileClient: boolean | undefined;

export function isMac() {
  return (m_isMac ??= navigator.userAgent.includes("Macintosh"));
}

export function isMobileClient() {
  return (m_isMobileClient ??= !!(
    navigator.userAgent.match(/Mobi/i) ||
    navigator.userAgent.match(/Android/i) ||
    navigator.userAgent.match(/iPhone/i)
  ));
}

export function clamp(value: number, min = 0, max = 1) {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function isClamp(value: number, min = 0, max = 1) {
  return value >= min && value <= max;
}
