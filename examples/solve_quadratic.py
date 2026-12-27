# Kinet scene v3
from manimgx import *

class Motion(Scene):
    def construct(self):
        DATA = {"end": 240, "bg": "#ffffff", "layers": [
            {"id":"eb8be370-0799-4895-8c63-9be25c76873b","kind":"Equation","nativeText":True,"name":"Equation","color":"#111111","hidden":False,"math":{"formula":"x^2+x=6"}, "keys": [
                {"frame":0,"x":640,"y":310,"size":740,"angle":0,"opacity":100,"ease":"Smooth"},
                {"frame":60,"x":640,"y":310,"size":740,"angle":0,"opacity":100,"ease":"Smooth","math":{"formula":"x^2+x-6=0"}},
                {"frame":120,"x":640,"y":310,"size":740,"angle":0,"opacity":100,"ease":"Smooth","math":{"formula":"(x+3)(x-2)=0"}},
                {"frame":180,"x":640,"y":310,"size":740,"angle":0,"opacity":100,"ease":"Smooth","math":{"formula":"x=-3,\\quad x=2"}}
            ]},
            {"id":"3a15adac-7dee-4f07-be49-ed186acbde61","kind":"Text","nativeText":True,"name":"Solve for x","color":"#168343","hidden":False,"outFrame":120, "keys": [
                {"frame":0,"x":640,"y":560,"size":400,"angle":0,"opacity":100,"ease":"Smooth"}
            ]}
        ]}

        # Kinet renderer
        # Generated 348ee807
        def _kinet_render(DATA):
            import json
            import numpy as np
            from manimgx import (config, ORIGIN, RIGHT, UP, DOWN, DEGREES, linear, Circle, Triangle, Square, Ellipse, Polygon, Text, VGroup, UpdateFromAlphaFunc, MathTex, Vector, Axes, VMobject, Write, Create, DrawBorderThenFill, GrowFromCenter, FadeIn)
            POLYGONS = {}

            PLOTS = json.loads("{}")

            TERMS = json.loads("{\"x^2+x=6\":[\"x^2\",\"+\",\"x\",\"=\",\"6\"],\"x^2+x-6=0\":[\"x^2\",\"+\",\"x\",\"-\",\"6\",\"=\",\"0\"],\"(x+3)(x-2)=0\":[\"(x+3)(x-2)\",\"=\",\"0\"],\"x=-3,\\\\quad x=2\":[\"x\",\"=\",\"-\",\"3,\\\\quad x\",\"=\",\"2\"]}")

            def math_keys(layer):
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
                labels = VGroup(Text("x",font="Arial",color=ink), Text("y",font="Arial",color=ink))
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
                    for r in range(max(map(len,rows))):
                        start=aa[r] if r<len(aa) else [bb[r][0] if r<len(bb) else [0,0]]
                        end=bb[r] if r<len(bb) else [start[0]]
                        n=max(2,len(start),len(end))
                        xy=((1-u)*points(start,n)+u*points(end,n))*[4/x,2.25/y]
                        path=VMobject(color=layer["color"],stroke_width=4).set_points_as_corners(np.c_[xy,np.zeros(n)])
                        draw=p.get("draw",100)/100
                        lengths=np.r_[0,np.linalg.norm(np.diff(xy,axis=0),axis=1).cumsum()]
                        if not draw or lengths[-1]<1e-8:
                            path.set_opacity(0)
                        elif draw<1:
                            part=np.interp(draw*lengths[-1],lengths,np.linspace(0,1,n))
                            path.pointwise_become_partial(path.copy(),0,part)
                        result.add(path)
                return result.scale(width/8,about_point=ORIGIN)

            def pose(keys, frame):
                left = keys[0]
                if frame <= left["frame"]:
                    return left
                for right in keys[1:]:
                    if frame < right["frame"]:
                        t = (frame - left["frame"]) / (right["frame"] - left["frame"])
                        u = {"Smooth": t*t*(3-2*t), "Linear": t, "Ease in": t*t,
                             "Ease out": t*(2-t), "Hold": 0}[left["ease"]]
                        return {"draw": left.get("draw",100) + u*(right.get("draw",100)-left.get("draw",100)), **{p: left[p] + u*(right[p]-left[p])
                                for p in ("x","y","size","angle","opacity")}}
                    left = right
                return left
            self.camera.background_color = DATA["bg"]
            unit = config.frame_width / 1280
            layers = [l for l in DATA["layers"] if not l["hidden"]]
            def make(l):
                if "math" in l:
                    return templates(l)
                if l["kind"] == "Text":
                    return Text(l["name"], color=l["color"]) if l.get("nativeText") or l.get("intro") else Text(l["name"], font="Arial", color=l["color"])
                if l["kind"] in POLYGONS:
                    points = POLYGONS[l["kind"]]
                    obj = Polygon(*[np.array([x, -y, 0]) for x,y in points])
                elif l["kind"] == "Ellipse":
                    obj = Ellipse(width=2, height=1.15)
                else:
                    obj = {"Circle": Circle, "Triangle": Triangle, "Box": Square}[l["kind"]]()
                return obj.set_fill(l["color"], opacity=1).set_stroke(width=0)
            originals = [make(l) for l in layers]
            group = VGroup(*(o.copy() for o in originals))
            def draw(objects, alpha):
                for obj, base, layer in zip(objects, originals, layers):
                    p = pose(layer["keys"], round(alpha * DATA["end"], 8))
                    if "math" in layer:
                        shape = math_frame(layer,base,round(alpha*DATA["end"],8),p,p["size"]*unit)
                    else:
                        shape = base.copy().scale_to_fit_width(p["size"] * unit).move_to(ORIGIN)
                    shape.rotate(-p["angle"] * DEGREES, about_point=ORIGIN)
                    shape.shift(unit * ((p["x"]-640)*RIGHT + (360-p["y"])*UP))
                    opacity = p["opacity"]/100 if alpha*DATA["end"]+1e-6 < layer.get("outFrame",36001) and alpha*DATA["end"] + 1e-6 >= layer["keys"][0]["frame"] else 0
                    if "math" in layer:
                        for part in shape.family_members_with_points():
                            part.set_fill(opacity=part.get_fill_opacity()*opacity, family=False)
                            part.set_stroke(opacity=part.get_stroke_opacity()*opacity, family=False)
                        obj.become(shape)
                    else:
                        obj.become(shape.set_opacity(opacity))
                    if "fillAlpha" in layer:
                        obj.set_fill(layer["color"],opacity=opacity*layer["fillAlpha"]).set_stroke(layer["color"],width=4,opacity=opacity)
                    effect = layer.get("intro")
                    keys = layer["keys"]
                    if effect and len(keys)>1:
                        elapsed = alpha * DATA["end"] - keys[0]["frame"]
                        duration_frames = keys[1]["frame"] - keys[0]["frame"]
                        if 0 <= elapsed < duration_frames:
                            animation = {"Write": Write, "Create": Create, "DrawBorderThenFill": DrawBorderThenFill, "GrowFromCenter": GrowFromCenter, "FadeIn": FadeIn}[effect](obj,run_time=duration_frames/60)
                            animation.begin()
                            animation.interpolate(elapsed/duration_frames)
                            obj.resume_updating()
            duration = DATA["end"] / 60
            if layers:
                draw(group, 0)
                self.add(group)
                self.play(UpdateFromAlphaFunc(group, draw, rate_func=linear), run_time=duration)
            else:
                self.wait(duration)
        _kinet_render(DATA)
        # End Kinet renderer
