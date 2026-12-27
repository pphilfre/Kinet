import type { Board } from "./motion";
import { stops } from "./mathTimeline";
import { parsePlot, pythonPlot } from "./maths";

// Kept conditional so legacy generated scenes retain byte-for-byte round trips.
export function plotRenderer(board: Board) {
  const states = board.layers
    .filter((l) => l.kind === "Graph")
    .flatMap((l) => stops(l).map((k) => k.math));
  if (
    !board.layers.some(
      (l) => l.kind === "Graph" && l.strokeWidth !== undefined,
    ) &&
    !states.some(
      (m) =>
        m.params ||
        m.xlabel ||
        m.ylabel ||
        m.grid ||
        m.intercepts ||
        m.compareWith ||
        m.point !== undefined,
    )
  )
    return "";
  const formulas = [
    ...new Set(
      states
        .flatMap((m) =>
          m.compareWith ? [m.formula!, m.compareWith] : [m.formula!],
        )
        .filter((f) => !f.startsWith("data:")),
    ),
  ];
  const functions = formulas
    .map((f) => JSON.stringify(f) + ": (lambda x,p: " + pythonPlot(f) + ")")
    .join(",\n    ");
  const defaults = Object.fromEntries(
    formulas.map((f) => [f, parsePlot(f).params]),
  );
  return `
    if kind=="Graph":
        functions={${functions}}
        defaults=${JSON.stringify(defaults)}
        formula=a["formula"]
        fn=functions.get(formula)
        if a.get("grid"):
            grid=VMobject(color="#a8b4cd",stroke_width=1,stroke_opacity=.28)
            for d,limit,length,half in [(RIGHT,x,4,UP*2.25),(UP,y,2.25,RIGHT*4)]:
                for k in range(-int(limit),int(limit)+1):
                    c=d*length*k/limit
                    grid.start_new_path(c-half)
                    grid.add_line_to(c+half)
            result.add(grid)
        if fn:
            params={}
            trackers=plot_trackers.setdefault(layer["id"],{})
            for key in defaults[formula]:
                v=a.get("params",{}).get(key,1)
                if key not in trackers:
                    trackers[key]=ValueTracker(v)
                trackers[key].set_value(v+u*(b.get("params",{}).get(key,v)-v) if formula==b["formula"] else v)
                params[key]=trackers[key].get_value()
            def evaluate(value):
                with np.errstate(all="ignore"):
                    try:
                        return float(fn(np.float64(value),params))
                    except (ValueError,TypeError,ArithmeticError):
                        return np.nan
            if formula==b["formula"] and a.get("params") and b.get("params") and i!=j:
                dynamic=[]
                row=[]
                for xx in np.linspace(a.get("from",-x),a.get("to",x),257):
                    yy=evaluate(xx)
                    if abs(yy)<=y:
                        row.append([round(xx,6),round(yy,6)])
                    else:
                        if len(row)>1:
                            dynamic.append(row)
                        row=[]
                if len(row)>1:
                    dynamic.append(row)
                aa=bb=dynamic
            def marker(xx,yy):
                result.add(Circle(radius=.09,color="#202020",stroke_width=1,fill_color=layer["color"],fill_opacity=1).move_to([4*xx/x,2.25*yy/y,0]))
            if a.get("compareWith"):
                other=functions[a["compareWith"]]
                def g(xx):
                    with np.errstate(all="ignore"):
                        try:
                            return float(other(np.float64(xx),params))
                        except (ValueError,TypeError,ArithmeticError):
                            return np.nan
                row=[]
                for index,xx in enumerate(np.linspace(a.get("from",-x),a.get("to",x),257)):
                    yy=g(xx)
                    if abs(yy)<=y:
                        row.append([4*xx/x,2.25*yy/y,0])
                    if not abs(yy)<=y or index==256:
                        if len(row)>1:
                            result.add(VMobject(color="#2563eb",stroke_width=3).set_points_as_corners(np.array(row)))
                        row=[]
                    dr=evaluate(xx)-yy
                    if index and np.isfinite(dl) and np.isfinite(dr) and dl!=dr and (dl==0 or dl*dr<0 or (index==256 and dr==0)):
                        low,high=previous,xx
                        for _ in range(32):
                            mid=(low+high)/2
                            if dl*(evaluate(mid)-g(mid))<=0:
                                high=mid
                            else:
                                low=mid
                        cross=(low+high)/2
                        value=evaluate(cross)
                        if abs(value)<=y and abs(value-g(cross))<1e-6:
                            marker(cross,value)
                    previous,dl=xx,dr
            if a.get("intercepts"):
                for row in aa:
                    for (x0,y0),(x1,y1) in zip(row,row[1:]):
                        if y0!=y1 and (y0==0 or y0*y1<0):
                            marker(x0-y0*(x1-x0)/(y1-y0),0)
            if "point" in a:
                t=a["point"]
                v=evaluate(t)
                if abs(v)<=y:
                    slope=(evaluate(t+.0001)-evaluate(t-.0001))/.0002
                    if a.get("tangent") and np.isfinite(slope):
                        ends=[]
                        for d in (-1,1):
                            dx=d*min(x*.35,x-d*t,(y-np.sign(slope)*d*v)/abs(slope) if slope else x)
                            ends.append([4*(t+dx)/x,2.25*(v+dx*slope)/y,0])
                        result.add(VMobject(color=layer["color"],stroke_width=2).set_points_as_corners(np.array(ends)))
                    marker(t,v)
`;
}
