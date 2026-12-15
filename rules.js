export const DICE_COUNT = 5;
export const names = [
  "一点",
  "二点",
  "三点",
  "四点",
  "五点",
  "六点",
  "全选",
  "四条",
  "葫芦",
  "小顺",
  "大顺",
  "快艇",
];
export function points(v) {
  if (v.length !== DICE_COUNT) throw new RangeError("必须使用五颗骰子");
  const c = Array.from(
      { length: 6 },
      (_, i) => v.filter((n) => n === i + 1).length,
    ),
    t = v.reduce((a, b) => a + b, 0),
    r = c.map((x) => +!!x).join("");
  return [
    ...c.map((n, i) => n * (i + 1)),
    t,
    Math.max(...c) >= 4 ? t : 0,
    c.includes(2) && c.includes(3) ? t : 0,
    r.includes("1111") ? 15 : 0,
    r.includes("11111") ? 30 : 0,
    c.includes(5) ? 50 : 0,
  ];
}
export const sum = (card, end = 12) =>
  card.slice(0, end).reduce((a, b) => a + (b || 0), 0);
export const total = (card) => sum(card) + (sum(card, 6) >= 63 ? 35 : 0);
