const defaults = [
  [12, 28, 8],
  [24, 8, 20],
];

const rowNames = ["A1: API-атака", "A2: Социнженерия"];
const colNames = ["B1: Патч API", "B2: Тренинг", "B3: WAF"];

const fmt = (value, digits = 3) => {
  if (!Number.isFinite(value)) return "нет";
  const rounded = Number(value.toFixed(digits));
  return String(rounded);
};

const pct = (value) => `${fmt(value * 100, 1)}%`;

function readMatrix() {
  const matrix = defaults.map((row) => [...row]);
  document.querySelectorAll("[data-cell]").forEach((input) => {
    const [i, j] = input.dataset.cell.split("-").map(Number);
    matrix[i][j] = Number(input.value);
  });
  return matrix;
}

function findDominance(matrix) {
  const rowDominated = [];
  const colDominated = [];

  for (let i = 0; i < matrix.length; i += 1) {
    for (let k = 0; k < matrix.length; k += 1) {
      if (i === k) continue;
      const weak = matrix[k].every((value, j) => value >= matrix[i][j]);
      const strict = matrix[k].some((value, j) => value > matrix[i][j]);
      if (weak && strict) rowDominated.push({ dominated: i, by: k });
    }
  }

  for (let j = 0; j < matrix[0].length; j += 1) {
    for (let k = 0; k < matrix[0].length; k += 1) {
      if (j === k) continue;
      const weak = matrix.every((row) => row[k] <= row[j]);
      const strict = matrix.some((row) => row[k] < row[j]);
      if (weak && strict) colDominated.push({ dominated: j, by: k });
    }
  }

  return { rowDominated, colDominated };
}

function reducedMatrix(matrix, dominance) {
  const removedCols = new Set(dominance.colDominated.map((item) => item.dominated));
  const activeCols = colNames.map((_, index) => index).filter((index) => !removedCols.has(index));
  return {
    activeRows: [0, 1],
    activeCols,
    matrix: matrix.map((row) => activeCols.map((j) => row[j])),
  };
}

function saddleInfo(matrix) {
  const rowMins = matrix.map((row) => Math.min(...row));
  const colMaxes = matrix[0].map((_, j) => Math.max(...matrix.map((row) => row[j])));
  const maximin = Math.max(...rowMins);
  const minimax = Math.min(...colMaxes);
  return {
    rowMins,
    colMaxes,
    maximin,
    minimax,
    hasSaddle: maximin === minimax,
  };
}

function solve2x2(matrix) {
  const [[a, b], [c, d]] = matrix;
  const denom = a - b - c + d;
  if (denom === 0) return null;

  const p = (d - c) / denom;
  const q = (d - b) / denom;
  const value = (a * d - b * c) / denom;
  return {
    p: [p, 1 - p],
    q: [q, 1 - q],
    value,
    h1: (x) => c + (a - c) * x,
    h2: (x) => d + (b - d) * x,
  };
}

function brownRobinson(matrix, iterations) {
  const rowCount = matrix.length;
  const colCount = matrix[0].length;
  const rowTotals = Array(rowCount).fill(0);
  const colTotals = Array(colCount).fill(0);
  const rowFreq = Array(rowCount).fill(0);
  const colFreq = Array(colCount).fill(0);
  const rows = [];
  let chosenRow = 0;

  for (let k = 1; k <= iterations; k += 1) {
    if (k > 1) {
      const maxTotal = Math.max(...rowTotals);
      chosenRow = rowTotals.findIndex((value) => value === maxTotal);
    }

    rowFreq[chosenRow] += 1;
    for (let j = 0; j < colCount; j += 1) {
      colTotals[j] += matrix[chosenRow][j];
    }

    const minTotal = Math.min(...colTotals);
    const chosenCol = colTotals.findIndex((value) => value === minTotal);
    colFreq[chosenCol] += 1;

    for (let i = 0; i < rowCount; i += 1) {
      rowTotals[i] += matrix[i][chosenCol];
    }

    const lower = Math.min(...colTotals) / k;
    const upper = Math.max(...rowTotals) / k;
    rows.push({
      k,
      chosenRow,
      chosenCol,
      lower,
      upper,
      approx: (lower + upper) / 2,
      rowP: rowFreq.map((value) => value / k),
      colQ: colFreq.map((value) => value / k),
    });
  }

  return rows;
}

function drawLineChart(canvas, datasets, options = {}) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);

  const pad = { left: 58, right: 24, top: 28, bottom: 48 };
  const xMin = options.xMin ?? 0;
  const xMax = options.xMax ?? 1;
  const allY = datasets.flatMap((set) => set.points.map((point) => point.y));
  const yMin = Math.min(options.yMin ?? Math.min(...allY), ...allY);
  const yMax = Math.max(options.yMax ?? Math.max(...allY), ...allY);
  const yPad = Math.max(1, (yMax - yMin) * 0.12);
  const low = yMin - yPad;
  const high = yMax + yPad;

  const sx = (x) => pad.left + ((x - xMin) / (xMax - xMin)) * (width - pad.left - pad.right);
  const sy = (y) => pad.top + (1 - (y - low) / (high - low)) * (height - pad.top - pad.bottom);

  ctx.strokeStyle = "#d9e0ec";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#5c667a";
  ctx.font = "13px Segoe UI, Arial";

  for (let i = 0; i <= 5; i += 1) {
    const y = low + ((high - low) * i) / 5;
    ctx.beginPath();
    ctx.moveTo(pad.left, sy(y));
    ctx.lineTo(width - pad.right, sy(y));
    ctx.stroke();
    ctx.fillText(fmt(y, 1), 10, sy(y) + 4);
  }

  ctx.strokeStyle = "#172033";
  ctx.beginPath();
  ctx.moveTo(pad.left, pad.top);
  ctx.lineTo(pad.left, height - pad.bottom);
  ctx.lineTo(width - pad.right, height - pad.bottom);
  ctx.stroke();

  datasets.forEach((set) => {
    ctx.strokeStyle = set.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    set.points.forEach((point, index) => {
      const x = sx(point.x);
      const y = sy(point.y);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    if (set.marker) {
      ctx.fillStyle = set.color;
      ctx.beginPath();
      ctx.arc(sx(set.marker.x), sy(set.marker.y), 6, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  let legendX = pad.left;
  datasets.forEach((set) => {
    ctx.fillStyle = set.color;
    ctx.fillRect(legendX, height - 24, 16, 4);
    ctx.fillStyle = "#172033";
    ctx.fillText(set.label, legendX + 22, height - 18);
    legendX += ctx.measureText(set.label).width + 70;
  });

  if (options.xLabel) {
    ctx.fillStyle = "#5c667a";
    ctx.fillText(options.xLabel, width - pad.right - 120, height - 10);
  }
}

function render() {
  const matrix = readMatrix();
  const dominance = findDominance(matrix);
  const reduced = reducedMatrix(matrix, dominance);
  const saddle = saddleInfo(reduced.matrix);
  const solution = reduced.matrix[0].length === 2 ? solve2x2(reduced.matrix) : null;
  const iterations = Math.max(8, Math.min(500, Number(document.querySelector("#iterationCount").value) || 80));
  const brownRows = brownRobinson(reduced.matrix, iterations);
  const brownLast = brownRows[brownRows.length - 1];

  document.querySelector("#matrixNote").textContent =
    `Исходная матрица A = [[${matrix[0].join(", ")}], [${matrix[1].join(", ")}]]. ` +
    `После удаления доминируемых столбцов: [[${reduced.matrix[0].join(", ")}], [${reduced.matrix[1].join(", ")}]].`;

  const dominanceText = [];
  dominanceText.push(`
    <div>
      <h3>Игрок A</h3>
      <p>${dominance.rowDominated.length ? "Есть доминируемые строки." : "Доминируемых стратегий у A нет: A1 лучше при B2, A2 лучше при B1 и B3."}</p>
    </div>
  `);
  dominanceText.push(`
    <div>
      <h3>Игрок B</h3>
      <p>${
        dominance.colDominated.length
          ? dominance.colDominated.map((item) => `${colNames[item.dominated]} доминируется стратегией ${colNames[item.by]}.`).join(" ")
          : "Доминируемых стратегий у B нет."
      }</p>
      <p class="note">Для B меньший выигрыш A лучше, поэтому столбец с меньшими значениями доминирует.</p>
    </div>
  `);
  document.querySelector("#dominanceText").innerHTML = dominanceText.join("");

  document.querySelector("#maximin").textContent = fmt(saddle.maximin);
  document.querySelector("#minimax").textContent = fmt(saddle.minimax);
  document.querySelector("#saddleConclusion").textContent = saddle.hasSaddle ? "есть" : "нет";
  document.querySelector("#saddleConclusion").className = saddle.hasSaddle ? "good" : "warn";

  if (solution) {
    document.querySelector("#heroValue").textContent = fmt(solution.value, 2);
    document.querySelector("#strategyA").textContent = `(${fmt(solution.p[0])}; ${fmt(solution.p[1])}) = ${pct(solution.p[0])} / ${pct(solution.p[1])}`;
    document.querySelector("#strategyB").textContent = `(${fmt(solution.q[0])}; ${fmt(solution.q[1])}) = ${pct(solution.q[0])} / ${pct(solution.q[1])}`;
    document.querySelector("#gameValue").textContent = fmt(solution.value, 2);
    document.querySelector("#graphFormula").textContent = `H1(p) = ${reduced.matrix[0][0] - reduced.matrix[1][0]}p + ${reduced.matrix[1][0]}, H2(p) = ${reduced.matrix[1][1]} ${reduced.matrix[0][1] - reduced.matrix[1][1] >= 0 ? "+" : "-"} ${Math.abs(reduced.matrix[0][1] - reduced.matrix[1][1])}p`;

    const points = Array.from({ length: 101 }, (_, index) => index / 100);
    drawLineChart(
      document.querySelector("#gameChart"),
      [
        { label: `${colNames[reduced.activeCols[0]]}`, color: "#0f766e", points: points.map((x) => ({ x, y: solution.h1(x) })), marker: { x: solution.p[0], y: solution.value } },
        { label: `${colNames[reduced.activeCols[1]]}`, color: "#b45309", points: points.map((x) => ({ x, y: solution.h2(x) })), marker: { x: solution.p[0], y: solution.value } },
      ],
      { xMin: 0, xMax: 1, xLabel: "p - вероятность A1" },
    );

    const x1 = solution.p[0] / solution.value;
    const x2 = solution.p[1] / solution.value;
    document.querySelector("#lpText").textContent =
      `Матрица после доминирования:
[${reduced.matrix[0][0]}  ${reduced.matrix[0][1]}]
[${reduced.matrix[1][0]}   ${reduced.matrix[1][1]}]

Задача игрока A:
F = x1 + x2 -> min
${reduced.matrix[0][0]}x1 + ${reduced.matrix[1][0]}x2 >= 1
${reduced.matrix[0][1]}x1 + ${reduced.matrix[1][1]}x2 >= 1
x1, x2 >= 0

Активные ограничения:
${reduced.matrix[0][0]}x1 + ${reduced.matrix[1][0]}x2 = 1
${reduced.matrix[0][1]}x1 + ${reduced.matrix[1][1]}x2 = 1

x1 = ${fmt(x1, 5)}
x2 = ${fmt(x2, 5)}
F = ${fmt(x1 + x2, 5)}
V = 1 / F = ${fmt(solution.value, 2)}
P* = (${fmt(solution.p[0])}; ${fmt(solution.p[1])})`;

    document.querySelector("#compareRows").innerHTML = [
      ["Графоаналитический", fmt(solution.value, 2), `(${fmt(solution.p[0])}; ${fmt(solution.p[1])})`, `(${fmt(solution.q[0])}; ${fmt(solution.q[1])})`],
      ["ЛП / симплекс", fmt(solution.value, 2), `(${fmt(solution.p[0])}; ${fmt(solution.p[1])})`, `(${fmt(solution.q[0])}; ${fmt(solution.q[1])})`],
      ["Браун-Робинсон", `≈${fmt(brownLast.approx, 2)}`, `≈(${fmt(brownLast.rowP[0])}; ${fmt(brownLast.rowP[1])})`, `≈(${fmt(brownLast.colQ[0])}; ${fmt(brownLast.colQ[1])})`],
    ].map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("");
  }

  const brownCanvasPoints = brownRows.map((row) => ({ x: row.k, y: row.approx }));
  const lowerPoints = brownRows.map((row) => ({ x: row.k, y: row.lower }));
  const upperPoints = brownRows.map((row) => ({ x: row.k, y: row.upper }));
  drawLineChart(
    document.querySelector("#brownChart"),
    [
      { label: "нижняя оценка", color: "#0f766e", points: lowerPoints },
      { label: "верхняя оценка", color: "#b91c1c", points: upperPoints },
      { label: "среднее", color: "#2563eb", points: brownCanvasPoints },
    ],
    { xMin: 1, xMax: iterations, xLabel: "номер итерации" },
  );

  const sampleRows = brownRows.slice(0, 12).concat(brownRows.length > 12 ? brownRows.slice(-8) : []);
  document.querySelector("#brownRows").innerHTML = sampleRows.map((row) => `
    <tr>
      <td>${row.k}</td>
      <td>${rowNames[row.chosenRow]}</td>
      <td>${colNames[reduced.activeCols[row.chosenCol]]}</td>
      <td>${fmt(row.lower, 2)}</td>
      <td>${fmt(row.upper, 2)}</td>
      <td>${fmt(row.approx, 2)}</td>
    </tr>
  `).join("");
}

document.querySelectorAll("input").forEach((input) => input.addEventListener("input", render));
document.querySelector("#resetBtn").addEventListener("click", () => {
  document.querySelectorAll("[data-cell]").forEach((input) => {
    const [i, j] = input.dataset.cell.split("-").map(Number);
    input.value = defaults[i][j];
  });
  document.querySelector("#iterationCount").value = 80;
  render();
});

render();
