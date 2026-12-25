/** Maps die/chassis conceptual temperature (°C) to scientific thermal palette */
export function tempToThermalColor(tempC: number): string {
  const t = Math.min(1, Math.max(0, (tempC - 28) / 72));
  if (t < 0.35) return '#0EA5E9'; // cool cyan-blue
  if (t < 0.6) return '#10B981'; // warm teal-green
  if (t < 0.8) return '#F59E0B'; // hot amber
  return '#EF4444'; // peak crimson
}
