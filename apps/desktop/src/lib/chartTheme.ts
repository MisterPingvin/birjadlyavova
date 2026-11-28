/** Кольори графіків із CSS-змінних поточної теми. */
export function chartTheme() {
  const styles = getComputedStyle(document.documentElement);
  const color = (name: string, alpha = 1) => {
    const [r, g, b] = styles.getPropertyValue(name).trim().split(/\s+/);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };
  return {
    background: color("--chart-bg"),
    text: color("--slate-400"),
    border: color("--slate-800"),
    grid: color("--slate-800", 0.55),
  };
}
