import { hasParts, parts } from "./parts";
import { stops } from "./mathTimeline";
import type { Board } from "./motion";

export function partsSource(source: string, b: Board) {
  const targets = b.layers.filter(hasParts);
  if (!targets.length) return source;
  const data = Object.fromEntries(
    targets.map((l) => [
      l.id,
      Object.fromEntries(
        stops(l).map((k) => {
          const tex = k.math.formula!,
            layout = parts(tex);
          return [tex, [layout.latex, layout.atoms.map((a) => a.text)]];
        }),
      ),
    ]),
  );
  const code = `
PARTS = json.loads(${JSON.stringify(JSON.stringify(data))})

def tagged_formula(values, color):
    latex, tokens = values
    glyphs = SingleStringMathTex(latex, color=color)
    groups = [glyphs.id_to_vgroup_dict.get("kin"+str(i), VGroup()) for i in range(len(tokens))]
    used = {id(g) for group in groups for g in group}
    rest = VGroup(*(g for g in glyphs if id(g) not in used))
    return VGroup(*groups,rest).scale_to_fit_width(1).move_to(ORIGIN)

def parts_frame(layer, base, a, b, u, width):
    layouts = PARTS[layer["id"]]
    old,new = a["formula"],b["formula"]
    result=base.copy().set_opacity(0)
    src,dst=[result[list(layouts).index(tex)] for tex in (old,new)]
    if old==new:
        src[-1].set_opacity(1)
        for n,part in enumerate(src.submobjects[:-1]):
            left,right=[s.get("parts",{}).get(str(n),{}) for s in (a,b)]
            def mix(name,default):
                return (1-u)*left.get(name,default)+u*right.get(name,default)
            part.scale(mix("scale",1)).shift(RIGHT*mix("x",0)+DOWN*mix("y",0)).set_opacity(mix("opacity",1))
        return result.scale(width,about_point=ORIGIN)
    values=[]
    for obj,step in ((src,a),(dst,b)):
        opacity=[]
        for n,part in enumerate(obj.submobjects[:-1]):
            adj=step.get("parts",{}).get(str(n))
            opacity.append(adj["opacity"] if adj else 1)
            if adj:
                part.scale(adj["scale"]).shift(RIGHT*adj["x"]+DOWN*adj["y"])
        values.append(opacity)
    src[-1].set_opacity(1-u)
    dst[-1].set_opacity(u)
    free=list(enumerate(layouts[new][1]))
    for i,token in enumerate(layouts[old][1]):
        part=src[i]
        match=next((v for v in free if v[1]==token),None)
        if match is None:
            part.shift(UP*.13*u).set_opacity(values[0][i]*(1-u)**2)
            continue
        free.remove(match)
        n=match[0]
        dest=dst[n]
        delta=dest.get_center()-part.get_center()
        part.shift(u*delta+DOWN*np.sin(np.pi*u)*np.clip(delta[0]*.55,-.17,.17))
        if part.width>1e-8:
            part.scale(1-u+u*dest.width/part.width)
        part.set_opacity((1-u)*values[0][i]+u*values[1][n])
    for i,_ in free:
        dst[i].shift(DOWN*.13*(1-u)).set_opacity(values[1][i]*u*u)
    return result.scale(width,about_point=ORIGIN)
`;
  return source
    .replace("\ndef math_keys(layer):", () => code + "\ndef math_keys(layer):")
    .replace(
      '    color, kind = layer["color"], layer["kind"]',
      `    color, kind = layer["color"], layer["kind"]
    if layer["id"] in PARTS:
        return VGroup(*(tagged_formula(v,color) for v in PARTS[layer["id"]].values()))`,
    )
    .replace(
      '    kind=layer["kind"]',
      `    kind=layer["kind"]
    if layer["id"] in PARTS:
        return parts_frame(layer,base,a,b,u,width)`,
    );
}
