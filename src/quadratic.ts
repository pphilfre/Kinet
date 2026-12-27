import { layer, type Board } from "./motion";
export function quadratic(): Board {
  const graph = layer("Graph", "#16a34a", 935, 360, 620);
  graph.name = "Quadratic";
  graph.math = {
    horizontal: 4,
    vertical: 5,
    formula: "ax² + bx + c",
    point: 1,
    tangent: true,
    params: { a: 1, b: -2, c: -1 },
  };
  graph.keys = [0, 120, 240, 360, 480].map((frame, i) => ({
    ...graph.keys[0],
    frame,
    math: {
      ...graph.math,
      params: {
        a: [1, 0.5, 1, 1.5, 1][i],
        b: [-2, 1, -2, 0, -2][i],
        c: [-1, 1, -1, -2, -1][i],
      },
    },
  }));
  const equation = layer("Equation", "#14201a", 320, 290, 515);
  equation.math = { formula: "f(x)=ax^2+bx+c" };
  const label = layer("Text", "#147843", 320, 418, 330);
  label.name = "Quadratic functions";
  return { bg: "#ffffff", end: 480, layers: [equation, label, graph] };
}
