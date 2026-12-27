import { plotRenderer } from "./plotRenderer";
import { terms } from "./maths";
import { stops, paths } from "./mathTimeline";
import type { Board } from "./motion";

// Keep Python self-contained. Only numeric samples cross the expression boundary.
export function animatedMath(source: string, board: Board) {
  const plots = Object.fromEntries(
    board.layers
      .filter((l) => l.kind === "Graph")
      .map((l) => [l.id, stops(l).map((k) => paths(k.math))]),
  );
  const tokens = Object.fromEntries(
    board.layers
      .filter((l) => l.kind === "Equation")
      .flatMap((l) =>
        stops(l).map((k) => [k.math.formula!, terms(k.math.formula!)]),
      ),
  );
  const head = source.indexOf("\nPLOTS =");
  const body = source.indexOf("\ndef pose(", head);
  const runtime = plotRenderer(board);
  const renderer = `
PLOTS = json.loads(${JSON.stringify(JSON.stringify(plots))})

TERMS = json.loads(${JSON.stringify(JSON.stringify(tokens))})

${runtime ? "plot_trackers={}\n\n" : ""}def math_keys(layer):
    return [(k, k.get("math", layer["math"])) for i,k in enumerate(layer["keys"]) if i==0 or "math" in k]

def templates(layer):
    color, kind = layer["color"], layer["kind"]
    if kind == "Equation":
        formulas = dict.fromkeys(m["formula"] for _,m in math_keys(layer))
        return VGroup(*(MathTex(*TERMS[tex],color=color).scale_to_fit_width(1).move_to(ORIGIN) for tex in formulas))
    if kind == "Vector":
        return Vector([1,0,0], color=color)
    ink = color if kind == "Axes" else "#a8b4cd"
    axes = Axes(x_range=[-4,4,1], y_range=[-2.25,2.25,1], x_length=8, y_length=4.5,
                tips=False, axis_config={"color":ink,"stroke_width":2,"include_ticks":False})
    ticks = VMobject(color=ink,stroke_width=2)
    labels = VGroup(Text(${runtime ? 'layer["math"].get("xlabel","x")' : '"x"'},font="Arial",color=ink), Text(${runtime ? 'layer["math"].get("ylabel","y")' : '"y"'},font="Arial",color=ink))
    labels[0].scale_to_fit_height(0.18).move_to([3.80,-0.24,0])
    labels[1].scale_to_fit_height(0.18).move_to([0.22,2.04,0])
    return VGroup(axes,ticks,labels)

def points(row,n):
    data=np.asarray(row)
    return np.stack([np.interp(np.linspace(0,len(row)-1,n), np.arange(len(row)), col) for col in data.T],axis=1)

def math_frame(layer, base, frame, p, width):
    keys=math_keys(layer)
    i=max([j for j,(k,_) in enumerate(keys) if k["frame"] <= frame] or [0])
    j=min(i+1,len(keys)-1)
    (left,a),(right,b)=keys[i],keys[j]
    t=max(0,(frame-left["frame"])/max(1,right["frame"]-left["frame"]))
    u=0 if i==j else {"Smooth":t*t*(3-2*t),"Linear":t,"Ease in":t*t,"Ease out":t*(2-t),"Hold":0}[left["ease"]]
    kind=layer["kind"]
    if kind=="Equation":
        result=base.copy()
        formulas = list(dict.fromkeys(m["formula"] for _,m in keys))
        old,new = a["formula"],b["formula"]
        result.set_opacity(0)
        source,target = result[formulas.index(old)],result[formulas.index(new)]
        if old == new:
            source.set_opacity(1)
        else:
            shared = bool(set(TERMS[old]).intersection(TERMS[new]))
            dist = .09 if shared else .62
            outgoing = max(0,1-u*2.25) if shared else 1-u
            incoming = max(0,1-(1-u)*2.25) if shared else u
            available=list(enumerate(TERMS[new]))
            for term,part in zip(TERMS[old],source):
                match=next((v for v in available if v[1]==term),None)
                if match is not None:
                    available.remove(match)
                    dest=target[match[0]]
                    pos=(1-u)*part.get_center()+u*dest.get_center()
                    pos += DOWN*np.sin(np.pi*u)*np.clip((dest.get_x()-part.get_x())*1.25,-.225,.225)
                    part.set_opacity(1).scale(1-u+u*dest.width/max(part.width,1e-8)).move_to(pos)
                else:
                    part.set_opacity(outgoing).shift(UP*dist*(1-outgoing))
            for n,_ in available:
                target[n].set_opacity(incoming).shift(DOWN*dist*(1-incoming))
        return result.scale(width,about_point=ORIGIN)
    x,y=[(1-u)*a[d]+u*b[d] for d in ("horizontal","vertical")]
    if kind=="Vector":
        if np.hypot(x,y)<1e-7:
            return base.copy().set_opacity(0)
        return Vector([x,y,0],color=layer["color"],stroke_width=6,tip_length=.28,
                      max_tip_length_to_length_ratio=.18).move_to(ORIGIN).scale(width/5)
    result=base.copy()
    ticks=result[1]
    for d,limit,length in [(RIGHT,x,4),(UP,y,2.25)]:
        half=.055*(UP if d[0] else RIGHT)
        for k in range(-int(limit+1e-8),int(limit+1e-8)+1):
            c=d*length*k/limit
            ticks.start_new_path(c-half)
            ticks.add_line_to(c+half)
    if kind=="Graph":
        rows=PLOTS[layer["id"]]
        aa,bb=rows[i],rows[j]
${
  runtime
    ? runtime
        .split("\n")
        .slice(1, -1)
        .map((s) => "    " + s)
        .join("\n") + "\n"
    : ""
}        for r in range(${runtime ? "max(len(aa),len(bb))" : "max(map(len,rows))"}):
            start=aa[r] if r<len(aa) else [bb[r][0] if r<len(bb) else [0,0]]
            end=bb[r] if r<len(bb) else [start[0]]
            n=max(2,len(start),len(end))
            xy=((1-u)*points(start,n)+u*points(end,n))*[4/x,2.25/y]
            path=VMobject(color=layer["color"],stroke_width=${runtime ? 'layer.get("strokeWidth",4)' : "4"}).set_points_as_corners(np.c_[xy,np.zeros(n)])
            draw=p.get("draw",100)/100
            lengths=np.r_[0,np.linalg.norm(np.diff(xy,axis=0),axis=1).cumsum()]
            if not draw or lengths[-1]<1e-8:
                path.set_opacity(0)
            elif draw<1:
                part=np.interp(draw*lengths[-1],lengths,np.linspace(0,1,n))
                path.pointwise_become_partial(path.copy(),0,part)
${
  board.layers.some((l) => l.fill)
    ? `            if layer.get("fill") and lengths[-1]>1e-8:
                region=Polygon([xy[0,0],0,0], *np.c_[xy,np.zeros(n)], [xy[-1,0],0,0], stroke_width=0,fill_color=layer["fill"],fill_opacity=.45)
                result.add(region)
`
    : ""
}            result.add(path)
    return result.scale(width/8,about_point=ORIGIN)
`;
  const tail = source
    .slice(body)
    .replace("return mathematical_object(l)", "return templates(l)");
  const from = tail.indexOf('if layer["kind"] == "Vector":'),
    to = tail.indexOf("shape.shift(unit", from);
  const opacity = tail.indexOf('if layer["kind"] == "Graph"', to);
  const parts = tail.indexOf(
    "for part in shape.family_members_with_points()",
    opacity,
  );
  if (head < 0 || body < 0 || from < 0 || to < 0 || opacity < 0 || parts < 0)
    throw Error("Motion renderer template mismatch");
  return (
    source.slice(0, head) +
    renderer +
    tail.slice(0, from) +
    `if "math" in layer:
                    shape = math_frame(layer,base,round(alpha*DATA["end"],8),p,p["size"]*unit)
                else:
                    shape = base.copy().scale_to_fit_width(p["size"] * unit).move_to(ORIGIN)
                shape.rotate(-p["angle"] * DEGREES, about_point=ORIGIN)
                ` +
    tail.slice(to, opacity) +
    tail.slice(parts)
  );
}
