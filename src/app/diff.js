// Small line diff for the Approve screen. Returns [{ type: " " | "+" | "-", line }].
export function lineDiff(a, b) {
  const x = a ? a.split("\n") : [], y = b ? b.split("\n") : [];
  if (x.length * y.length > 4_000_000) return [...x.map((line) => ({ type: "-", line })), ...y.map((line) => ({ type: "+", line }))];
  const n = x.length, m = y.length, L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { out.push({ type: " ", line: x[i] }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) out.push({ type: "-", line: x[i++] });
    else out.push({ type: "+", line: y[j++] });
  }
  while (i < n) out.push({ type: "-", line: x[i++] });
  while (j < m) out.push({ type: "+", line: y[j++] });
  return out;
}
