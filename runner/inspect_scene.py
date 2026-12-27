"""Static Manim importer. Only interpret a bounded set of AST nodes, never run project code."""

import ast
import json
import math
import re
import sys

if __package__:
    from .redraw import Redraw
else:
    from pathlib import Path

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from redraw import Redraw

COLORS = dict(
    GREY_B="#bbbbbb",
    GRAY_B="#bbbbbb",
    WHITE="#ffffff",
    BLACK="#000000",
    BLUE_B="#9cdceb",
    TEAL_A="#acead7",
    BLUE_D="#29abca",
    TEAL_C="#5cd0b3",
    BLUE="#58c4dd",
    RED="#fc6255",
    YELLOW="#ffff00",
    GREEN="#83c167",
    TEAL="#5cd0b3",
    PURPLE="#9a72ac",
    PINK="#d147bd",
    ORANGE="#ff862f",
    GOLD="#f0ac5f",
    GREY="#888888",
    GRAY="#888888",
    MAROON="#c55f73",
)
VECTORS = dict(
    UP=(0, 1),
    DOWN=(0, -1),
    RIGHT=(1, 0),
    LEFT=(-1, 0),
    ORIGIN=(0, 0),
    UR=(1, 1),
    UL=(-1, 1),
    DR=(1, -1),
    DL=(-1, -1),
)
KINDS = dict(
    Circle="Circle",
    Square="Box",
    Triangle="Triangle",
    Dot="Circle",
    Rectangle="Rectangle",
    Ellipse="Ellipse",
    Star="Star",
    Text="Text",
    MathTex="Equation",
    Tex="Equation",
    Vector="Vector",
    Axes="Axes",
    NumberPlane="Axes",
    Arrow="Arrow",
    Line="Line",
    RegularPolygon="Hexagon",
    Polygon="Rectangle",
    Polygram="Rectangle",
    RoundedRectangle="Rectangle",
    ComplexPlane="Axes",
    Arc="Line",
    Sector="Circle",
    CubicBezier="Line",
    DashedLine="Line",
    DoubleArrow="Arrow",
    ArrowVectorField="Arrow",
)


def name(n):
    return getattr(n, "id", getattr(n, "attr", ""))


def arg(call, key, pos=None):
    return next(
        (k.value for k in call.keywords if k.arg == key),
        call.args[pos] if pos is not None and pos < len(call.args) else None,
    )


def bounded(v, lo, hi):
    return min(hi, max(lo, v))


def plugin_layout(tree, method, lines, offset, groups, val):
    """Locate named mobjects without importing plugins or running the scene."""
    transforms = {"initialize_board","load_fen","move_to", "shift", "scale", "rotate", "to_edge", "next_to", "set_color"}
    objects = []
    bindings = {}
    aliases = {a.asname or a.name: a.name for n in tree.body
               if isinstance(n, ast.ImportFrom) for a in n.names}
    transforms_by_name = {}
    frame = dict(pixel_height=1080, pixel_width=1920, frame_height=8)
    for stmt in tree.body:
        if isinstance(stmt, ast.Assign) and isinstance(stmt.targets[0], ast.Attribute):
            target = stmt.targets[0]
            if name(target.value) == "config" and target.attr in (*frame, "frame_width"):
                v = val(stmt.value)
                if type(v) in (int,float) and 0 < v < 100000:
                    frame[target.attr] = v

    def constructor(expr):
        while isinstance(expr, ast.Call) and name(expr.func) in transforms and isinstance(expr.func, ast.Attribute):
            expr = expr.func.value
        if isinstance(expr, ast.Name):
            expr = bindings.get(expr.id)
        return expr if isinstance(expr, ast.Call) else None

    def kind(call):
        key = name(call.func) if call else ""
        return aliases.get(key, key)

    def location(stmt):
        line = lines[stmt.end_lineno-1].rstrip("\r\n")
        return offset(stmt.end_lineno, len(line.encode()))

    def apply(item, call):
        if not call.args:
            return
        value = val(call.args[0])
        op = name(call.func)
        if op == "scale" and type(value) in (int,float) and 0 < value <= 100:
            item["scale"] *= value
        if op in ("move_to", "shift") and isinstance(value,tuple) and len(value)>=2 and all(type(v) in (int,float) for v in value[:2]):
            for axis,v in zip(("x","y"),value):
                item[axis] = v + (item[axis] if op=="shift" else 0)

    named = set()
    for stmt in method.body:
        if isinstance(stmt, ast.Expr) and isinstance(stmt.value, ast.Call):
            call = stmt.value
            if isinstance(call.func,ast.Attribute) and isinstance(call.func.value,ast.Name):
                var = call.func.value.id
                if var in transforms_by_name and name(call.func) in transforms:
                    if lines[stmt.lineno-1].rstrip().endswith("# Kinet position"):
                        transforms_by_name.pop(var)
                    else:
                        item = transforms_by_name[var]
                        apply(item,call)
                        item["at"] = location(stmt)
                    continue
        # Never insert a movement after the object has been consumed by a scene or animation.
        for ref in ast.walk(stmt):
            if isinstance(ref,ast.Name) and isinstance(ref.ctx,ast.Load):
                transforms_by_name.pop(ref.id,None)
        if not isinstance(stmt, (ast.Assign,ast.AnnAssign)):
            continue
        target = stmt.targets[0] if isinstance(stmt,ast.Assign) else stmt.target
        if not isinstance(target,ast.Name) or target.id in named:
            continue
        var = target.id
        named.add(var)
        bindings[var] = stmt.value
        call = constructor(stmt.value)
        cls = kind(call)
        if not cls or not cls[0].isupper() or cls.endswith(("Animation","Tracker","Layer","Config","Style")):
            continue
        if cls in {"Create","Write","FadeIn","FadeOut","Transform","AnimationGroup","Succession","Wait","LaggedStart","ReplacementTransform","Rotate","GrowFromCenter","Indicate"}:
            continue
        line = lines[stmt.lineno-1]
        pad = line.encode()[:stmt.col_offset].decode()
        if not pad.isspace() or ";" in lines[stmt.end_lineno-1]:
            continue
        item = dict(var=var, kind=cls, group=groups.get(call,cls),pad=pad,
                    at=location(stmt), x=0, y=0, scale=1, layers=[])
        if cls == "NeuralNetwork":
            nodes = arg(call,"input_layers",0)
            if isinstance(nodes,ast.Name):
                nodes=bindings.get(nodes.id)
            elements = nodes.elts if isinstance(nodes,(ast.List,ast.Tuple)) else nodes.values if isinstance(nodes,ast.Dict) else []
            if 0 < len(elements)<=100 and not any(isinstance(el,ast.Starred) for el in elements):
                for el in elements:
                    layer = constructor(el)
                    item["layers"].append(dict(kind=kind(layer) or "Layer",group=groups.get(layer,"")))
            item["vertical"] = val(arg(call,"layout_direction")) == "top_to_bottom" if arg(call,"layout_direction") else False
        expr = stmt.value
        chain = []
        while isinstance(expr,ast.Call) and expr is not call and isinstance(expr.func,ast.Attribute):
            chain.append(expr)
            expr = expr.func.value
        for transform in reversed(chain):
            apply(item,transform)
        objects.append(item)
        transforms_by_name[var]=item
    height = frame["frame_height"]
    if "frame_width" in frame:
        height = frame["frame_width"]*frame["pixel_height"]/frame["pixel_width"]
    return dict(objects=objects[:100],height=max(0.1,min(1000,height)))


def inspect(source, selected="", modules=None):
    tree = ast.parse(source)
    # Python AST columns count UTF-8 bytes. The editor indexes UTF-16 code units.
    lines = re.findall(r"[^\r\n]*(?:\r\n?|\n|$)", source)
    starts = [0]
    for line in lines:
        starts.append(starts[-1] + len(line.encode("utf-16-le")) // 2)

    def offset(line, col):
        prefix = lines[line - 1].encode()[:col].decode()
        return starts[line - 1] + len(prefix.encode("utf-16-le")) // 2

    helper_calls = []

    def span(n):
        if helper_calls:
            n = helper_calls[0]
        return [offset(n.lineno, n.col_offset), offset(n.end_lineno, n.end_col_offset)]

    bindings = {}
    env = dict(
        e=math.e, PI=math.pi, TAU=math.tau, DEGREES=math.pi / 180, **VECTORS, **COLORS
    )
    objects, layers, warnings = {}, [], set()
    time, bg = 0, "#000000"
    classes = [
        c
        for c in tree.body
        if isinstance(c, ast.ClassDef)
        and any(name(b).endswith("Scene") or name(b) in ("Slide", "ThreeDSlide") for b in c.bases)
    ]
    scene = next(
        (c for c in classes if c.name == selected),
        classes[0] if classes and not selected else None,
    )
    if not scene:
        raise ValueError("No matching Scene class found")
    if sum(c.name == scene.name for c in classes) > 1:
        raise ValueError("Give each Scene class a unique name.")
    method = next(
        (
            f
            for f in scene.body
            if isinstance(f, ast.FunctionDef) and f.name == "construct"
        ),
        None,
    )
    if not method:
        raise ValueError("Define construct(self) in this scene to edit it visually.")
    body = method.body
    plan = dict(
        method=span(method),
        pad=lines[method.lineno - 1][: method.col_offset],
        bindings=bindings,
        decorated=bool(method.decorator_list),
    )
    # Generated data is read from the expression that actually runs. Never
    # restore an out-of-date header or execute expressions to recover a scene.
    managed = next(
        (
            n
            for n in body
            if isinstance(n, ast.Assign)
            and name(n.targets[0]) == "DATA"
            and isinstance(n.value, ast.Dict)
        ),
        None,
    )
    markers = [
        i
        for i in range(method.lineno - 1, method.end_lineno)
        if lines[i].strip() == "# Kinet renderer"
    ]
    if managed and not markers and "# End Kinet renderer" in source:
        raise ValueError("Restore the Kinet renderer markers before editing visually.")
    if markers:
        start = markers[0]
        end = next(
            (
                i
                for i in range(start + 1, len(lines))
                if lines[i].strip() == "# End Kinet renderer"
            ),
            None,
        )
        if (
            managed is None
            or end is None
            or end > method.end_lineno
            or len(markers) != 1
        ):
            raise ValueError(
                "Keep the DATA dictionary and both Kinet renderer markers in construct."
            )
        try:
            data = ast.literal_eval(managed.value)
        except (TypeError, ValueError):
            raise ValueError("Use literal values for DATA in Studio.")
        plan.update(
            data=span(managed.value),
            renderer=[starts[start], starts[end] + len(lines[end].rstrip("\r\n"))],
            indent=lines[start][: len(lines[start]) - len(lines[start].lstrip())],
        )
        # Keep extra statements and inspect them independently from the generated loop.
        body = [
            n
            for n in body
            if n is not managed and (n.lineno <= start or n.lineno > end + 1)
        ]
        if not body:
            return dict(scene=scene.name, board=data, warnings=[], plan=plan)
        if any(
            isinstance(n, ast.Assign) and name(n.targets[0]) == "DATA" for n in body
        ):
            raise ValueError("Use a single DATA assignment per scene.")
        plan["managedBoard"] = data
        bg = data["bg"]
    elif source.startswith("# Kinet motion v") and scene.name == "Motion":
        data_node = next(
            (
                n.value
                for n in tree.body
                if isinstance(n, ast.Assign) and name(n.targets[0]) == "DATA"
            ),
            None,
        )
        if (
            not isinstance(data_node, ast.Call)
            or name(data_node.func) != "loads"
            or not data_node.args
        ):
            raise ValueError(
                "Cannot read the executable DATA assignment in this legacy scene."
            )
        data = json.loads(ast.literal_eval(data_node.args[0]))
        if source.startswith("# Kinet motion v1 "):
            data["end"] *= 2
            for l in data["layers"]:
                for k in l["keys"]:
                    k["frame"] *= 2
        plan["legacy"] = True
        return dict(
            scene=scene.name, board=data, warnings=["Legacy renderer"], plan=plan
        )
    prefix = "obj"
    if "managedBoard" in plan:
        used = {l["id"] for l in data["layers"]}
        while any(value.startswith(prefix) for value in used):
            prefix = "_" + prefix

    functions = {n.name: n for n in body if isinstance(n, ast.FunctionDef)}
    tracks = {}
    centers = {}
    factories = {f.name: f for f in tree.body if isinstance(f, ast.FunctionDef)}
    namespaces = {}
    for statement in tree.body:
        if isinstance(statement, ast.ImportFrom) and statement.module in (
            modules or {}
        ):
            try:
                definitions = ast.parse(modules[statement.module]).body
            except SyntaxError:
                warnings.add("Invalid helper module")
                continue
            by_name = {f.name: f for f in definitions if isinstance(f, ast.FunctionDef)}
            for item in statement.names:
                if item.name in by_name:
                    factories[item.asname or item.name] = by_name[item.name]
                    namespaces[item.asname or item.name] = by_name
    parameters = []

    def parameter(label, node):
        value = val(node)
        if (
            isinstance(value, (int, float))
            or isinstance(value, str)
            and re.fullmatch("#[a-fA-F0-9]{6}", value)
        ):
            parameters.append(dict(name=label, value=value, span=span(node)))

    def bind(l, n):
        binding = {"expr": span(n)}
        if (ink := arg(n, "color")) is not None:
            binding["color"] = span(ink)
        if (
            l["kind"] in ("Text", "Equation")
            and (first := arg(n, "text", 0)) is not None
            and len(n.args) <= 1
        ):
            binding["text"] = span(first)
        bindings[l["id"]] = binding

    grids, point_lists = {}, {}
    decorations, z_order = {}, {}
    budget = 100000

    numeric_calls = set()

    def val(n, default=None):
        nonlocal budget
        budget -= 1
        if budget < 0:
            raise ValueError("Expression exceeds Studio limits")
        if isinstance(n, ast.JoinedStr):
            parts = []
            for item in n.values:
                if isinstance(item, ast.Constant):
                    parts.append(item.value)
                else:
                    v = val(item.value)
                    fmt = val(item.format_spec, "")
                    if not isinstance(v, (int, float)) or not re.fullmatch(
                        r"(?:[.]\d{1,2}f)?", fmt
                    ):
                        return default
                    parts.append(format(v, fmt))
            return "".join(parts)[:512]
        if isinstance(n, ast.ListComp) and len(n.generators) == 1:
            g = n.generators[0]
            if isinstance(g.iter, ast.Tuple) and len(g.iter.elts) <= 150 and not g.ifs:
                values = [scoped(n.elt, name(g.target), val(i)) for i in g.iter.elts]
                if all(isinstance(v, (int, float)) for v in values):
                    return values
        if isinstance(n, ast.Subscript) and isinstance(n.slice, ast.Slice):
            values = val(n.value)
            if isinstance(values, list):
                return values[
                    slice(
                        *(
                            int(num(v)) if v else None
                            for v in (n.slice.lower, n.slice.upper)
                        )
                    )
                ]
        if isinstance(n, ast.Subscript) and isinstance(n.slice, ast.Constant):
            pair = val(n.value)
            if (
                isinstance(pair, (list, tuple))
                and len(pair) >= 2
                and n.slice.value in (0, 1)
            ):
                return pair[n.slice.value]
        if isinstance(n, ast.Call):
            fn = name(n.func)
            if fn == "str" and len(n.args) == 1:
                v = val(n.args[0])
                return str(v) if isinstance(v, (int, float, str)) else default
            if fn == "linspace" and len(n.args) == 3:
                a, b, count = [num(v) for v in n.args]
                if 2 <= count <= 512:
                    return [
                        a + i * (b - a) / (int(count) - 1) for i in range(int(count))
                    ]
            if fn == "sum" and isinstance(n.func, ast.Attribute):
                values = val(n.func.value)
                if isinstance(values, list):
                    return sum(values)
            scope = (
                namespaces.get(name(helper_calls[0].func), factories)
                if helper_calls
                else factories
            )
            if fn in scope and not numeric_calls and isinstance(n.func, ast.Name):
                func = scope[fn]
                if (
                    not func.decorator_list
                    and len(func.args.args) == len(n.args)
                    and isinstance(func.body[-1], ast.Return)
                    and all(isinstance(v, ast.Assign) for v in func.body[:-1])
                ):
                    saved = env.copy()
                    numeric_calls.add(fn)
                    try:
                        env.update(
                            {a.arg: val(v) for a, v in zip(func.args.args, n.args)}
                        )
                        for stmt in func.body[:-1]:
                            v = val(stmt.value)
                            if v is None:
                                return default
                            env[name(stmt.targets[0])] = v
                        return val(func.body[-1].value, default)
                    finally:
                        env.clear()
                        env.update(saved)
                        numeric_calls.clear()
            if isinstance(n.func, ast.Attribute):
                base = objects.get(name(n.func.value))
                if base:
                    layer = base[0]
                    pose = layer["keys"][-1]
                    cx, cy = (pose["x"] - 640) / 90, (360 - pose["y"]) / 90
                    if fn == "get_center":
                        return cx, cy
                    if fn in ("get_start", "get_end") and layer["kind"] in (
                        "Circle",
                        "Line",
                        "Arrow",
                    ):
                        a = -math.radians(pose["angle"])
                        r = (
                            pose["size"]
                            / 180
                            * (
                                -1
                                if fn == "get_start" and layer["kind"] != "Circle"
                                else 1
                            )
                        )
                        return cx + r * math.cos(a), cy + r * math.sin(a)
                    if (
                        fn in ("c2p", "coords_to_point")
                        and layer["id"] in grids
                        and len(n.args) >= 2
                    ):
                        return project(layer, num(n.args[0]), num(n.args[1]))
            if fn in ("sin", "cos", "exp", "sqrt", "tan", "log") and len(n.args) == 1:
                v = val(n.args[0])
                if isinstance(v, list):
                    try:
                        return [bounded(getattr(math, fn)(x), -1e6, 1e6) for x in v]
                    except (ValueError, ArithmeticError):
                        return default
                if isinstance(v, (float, int)):
                    try:
                        return bounded(getattr(math, fn)(v), -1e6, 1e6)
                    except ArithmeticError:
                        return default
                    except ValueError:
                        return default
        if isinstance(n, ast.Constant) and type(n.value) in (float, int, str):
            if isinstance(n.value, str):
                return n.value[:512]
            return bounded(n.value, -1e6, 1e6)
        if isinstance(n, (ast.Name, ast.Attribute)):
            return env.get(name(n), default)
        if isinstance(n, ast.Call) and name(n.func) in ("array", "asarray") and n.args:
            return val(n.args[0], default)
        if isinstance(n, (ast.List, ast.Tuple)) and len(n.elts) >= 2:
            return tuple(num(e, 0) for e in n.elts[:2])
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, ast.USub):
            x = val(n.operand)
            if isinstance(x, tuple):
                return tuple(-z for z in x)
            if isinstance(x, (float, int)):
                return -x
        if isinstance(n, ast.BinOp):
            a, b = val(n.left), val(n.right)

            if isinstance(n.op, ast.Add) and isinstance(a, str) and isinstance(b, str):
                return (a + b)[:512]

            def calc(x, y):
                if isinstance(n.op, ast.Mult):
                    z = x * y
                elif isinstance(n.op, ast.Div) and y:
                    z = x / y
                elif (
                    isinstance(n.op, ast.Pow)
                    and abs(y) <= 32
                    and (x > 0 or (x == 0 and y >= 0) or (x < 0 and int(y) == y))
                ):
                    z = float(x) ** y
                elif isinstance(n.op, ast.Add):
                    z = x + y
                elif isinstance(n.op, ast.Sub):
                    z = x - y
                else:
                    warnings.add("Unsupported arithmetic")
                    return 0
                return bounded(z, -1e6, 1e6)

            if isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
                return [calc(x, y) for x, y in zip(a, b)]
            if all(isinstance(z, (float, int, tuple)) for z in (a, b)):
                if isinstance(a, tuple) or isinstance(b, tuple):
                    return tuple(
                        calc(x, y)
                        for x, y in zip(
                            a if isinstance(a, tuple) else (a, a),
                            b if isinstance(b, tuple) else (b, b),
                        )
                    )
                return calc(a, b)
        return default

    def num(n, d=1):
        if n is None:
            return d
        v = val(n)
        if not isinstance(v, (int, float)):
            warnings.add("Dynamic values")
            return d
        return v

    def vec(n, d=(0, 0)):
        if n is None:
            return d
        v = val(n)
        if isinstance(v, tuple):
            return v
        warnings.add("Dynamic position")
        return d

    def color(n, d="#ffffff"):
        if n is None:
            return d
        v = val(n)
        if not isinstance(v, str) or not re.fullmatch("#[a-fA-F0-9]{6}", v):
            warnings.add("Dynamic colour")
        return v if isinstance(v, str) and re.fullmatch("#[a-fA-F0-9]{6}", v) else d

    def apply(k, c, l):
        f = name(c.func)
        a = arg(
            c,
            "color"
            if f in ("set_color", "set_fill", "set_stroke")
            else "point_or_mobject",
            0,
        )
        if f == "add_coordinates":
            if (
                l["id"] in grids
                and len(c.args) == 2
                and all(isinstance(v, (ast.List, ast.Tuple)) for v in c.args)
            ):
                a, b, u, v = grids[l["id"]]
                marks = decorations.setdefault(l["id"], [])
                for axis, values in enumerate(c.args):
                    for node in values.elts:
                        value = num(node)
                        text = f"{value:g}"
                        x, y = project(
                            l,
                            value if not axis else bounded(0, a, b),
                            value if axis else bounded(0, u, v),
                        )
                        w = 12 * len(text)
                        marks.append(
                            dict(
                                kind="Text",
                                name=text,
                                color=l["color"],
                                nativeText=True,
                                x=640 + x * 90 - (w / 2 + 12 if axis else 0),
                                y=360 - y * 90 + (0 if axis else 21),
                                size=w,
                                aspect=20 / w,
                            )
                        )
            else:
                warnings.add("Axis numbers")
            return
        if f == "set_z_index":
            z_order[l["id"]] = num(a, 0)
            return
        if f in ("shift", "move_to", "to_edge", "to_corner", "next_to"):
            if f == "next_to":
                base = objects.get(name(a))
                if (
                    not base
                    and isinstance(a, ast.Call)
                    and isinstance(point := val(a), tuple)
                ):
                    x, y = vec(arg(c, "direction", 1), (1, 0))
                    buff = num(arg(c, "buff", 2), 0.25) * 90
                    k.update(
                        x=640 + 90 * point[0] + x * (buff + k["size"] / 2),
                        y=360
                        - 90 * point[1]
                        - y * (buff + k["size"] * l.get("aspect", 1) / 2),
                    )
                    return
                if not base:
                    warnings.add(f)
                    return
                x, y = vec(arg(c, "direction", 1), (1, 0))
                target = base[0]["keys"][-1]
                buff = num(arg(c, "buff", 2), 0.25) * 90
                horizontal = (target["size"] + k["size"]) / 2 + buff
                vertical = (
                    target["size"] * base[0].get("aspect", 1)
                    + k["size"] * l.get("aspect", 1)
                ) / 2 + buff
                k.update(x=target["x"] + x * horizontal, y=target["y"] - y * vertical)
            else:
                x, y = vec(a)
                if f == "shift":
                    k.update(x=k["x"] + 90 * x, y=k["y"] - 90 * y)
                elif f == "move_to":
                    k.update(x=640 + 90 * x, y=360 - 90 * y)
                else:
                    buff = num(arg(c, "buff", 1), 0.5) * 90
                    if x:
                        k["x"] = 640 + x * (640 - buff - k["size"] / 2)
                    if y:
                        k["y"] = 360 - y * (
                            360 - buff - k["size"] * l.get("aspect", 1) / 2
                        )
        elif f == "scale":
            k["size"] *= num(a)
        elif f in ("scale_to_fit_width", "set_width"):
            k["size"] = num(a) * 90
        elif f == "rotate":
            k["angle"] -= num(a) * 180 / math.pi
        elif f == "set_opacity":
            k["opacity"] = num(a) * 100
        elif f == "set_color":
            l["color"] = color(a, l["color"])
            l.pop("contourColors", None)
        elif f == "set_fill":
            l["color"] = color(a, l["color"])
            l["fillAlpha"] = bounded(
                num(arg(c, "opacity", 1), l.get("fillAlpha", 1)), 0, 1
            )
        elif f == "set_stroke":
            l["color"] = color(a, l["color"])
            if (width := arg(c, "width", 1)) is not None:
                l["strokeWidth"] = bounded(num(width) * 0.6, 0, 600)
        else:
            warnings.add(f)
        for key, (lo, hi) in dict(
            x=(-1280, 2560),
            y=(-720, 1440),
            size=(2, 2560),
            angle=(-3600, 3600),
            opacity=(0, 100),
        ).items():
            k[key] = bounded(k[key], lo, hi)

    def project(layer, x, y):
        a, b, c, d = grids[layer["id"]]
        k = layer["keys"][-1]
        w = k["size"] / 90
        return (
            (k["x"] - 640) / 90 + w * ((x - a) / (b - a) - 0.5),
            (360 - k["y"]) / 90 + w * layer["aspect"] * ((y - c) / (d - c) - 0.5),
        )

    def scoped(node, key, value):
        old = env.get(key)
        env[key] = value
        try:
            return val(node)
        finally:
            if old is None:
                env.pop(key, None)
            else:
                env[key] = old

    def geometry(l, rows, closed=False):
        pts = [p for row in rows for p in row]
        if not pts or len(pts) > 4096:
            raise ValueError("Invalid path or too many points")
        xs, ys = zip(*pts)
        x, y = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
        w = max(xs) - min(xs)
        h = max(ys) - min(ys)
        if w < 1e-6:
            if h < 1e-6:
                warnings.add("Zero length path")
                return
            # Store a vertical path horizontally so scale_to_fit_width is defined.
            rows = [[(x + (v - y), y - (u - x)) for u, v in row] for row in rows]
            w, h = h, w
            l["keys"][0]["angle"] = -90
        l["keys"][0].update(
            x=640 + 90 * x, y=360 - 90 * y, size=bounded(90 * w, 2, 2560)
        )
        l.update(
            aspect=max(0.01, h / w),
            closed=closed,
            contours=[
                [
                    [round((u - x) / w, 7) or 0, round((y - v) / w, 7) or 0]
                    for u, v in row
                ]
                for row in rows
            ],
        )
        l.setdefault("fillAlpha", 0)

    def samples(node, default):
        if node is None:
            return default
        if isinstance(node, (ast.List, ast.Tuple)) and len(node.elts) in (2, 3):
            a, b = vec(node)
            step = num(node.elts[2]) if len(node.elts) == 3 else 1
            if b > a and step > 0 and (b - a) / step <= 150:
                return a, b, step
        warnings.add("Dynamic range")
        return default

    def ticks(r):
        a, b, step = r
        return [a + i * step for i in range(1 + int((b - a) / step + 1e-8))]

    def iterations(it):
        if not isinstance(it, ast.Call) or len(it.args) != 1:
            return None
        if name(it.func) == "range":
            return range(int(bounded(num(it.args[0]), 0, 150)))
        g = it.args[0]
        if (
            name(it.func) == "enumerate"
            and isinstance(g, ast.Call)
            and name(g.func) == "color_gradient"
            and len(g.args) == 2
            and isinstance(g.args[0], ast.List)
            and len(g.args[0].elts) == 2
        ):
            a, b = [bytes.fromhex(color(v)[1:]) for v in g.args[0].elts]
            count = int(bounded(num(g.args[1]), 1, 150))
            return enumerate(
                "#"
                + bytes(
                    round(x + (y - x) * i / max(1, count - 1)) for x, y in zip(a, b)
                ).hex()
                for i in range(count)
            )
        return None

    def factory(fn, call, label):
        # Keep helper locals isolated. Only the call site has an editable span.
        if helper_calls or fn.decorator_list or len(fn.args.args) != len(call.args):
            warnings.add(fn.name)
            return []
        old_env, old_objects = env.copy(), objects.copy()
        helper_calls.append(call)
        try:
            for param, node in zip(fn.args.args, call.args):
                if name(node) in old_objects:
                    objects[param.arg] = old_objects[name(node)]
                else:
                    env[param.arg] = val(node)

            def block(stmts, allow_loop):
                nonlocal time
                for stmt in stmts:
                    if isinstance(stmt, ast.Return):
                        return resolve(stmt.value, label)
                    if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1:
                        target = stmt.targets[0]
                        if isinstance(target, ast.Tuple) and isinstance(
                            stmt.value, ast.Tuple
                        ):
                            env.update(
                                {
                                    name(k): val(v)
                                    for k, v in zip(target.elts, stmt.value.elts)
                                }
                            )
                        elif isinstance(target, ast.Name):
                            v = val(stmt.value)
                            if v is None:
                                objects[target.id] = resolve(stmt.value, target.id)
                            else:
                                env[target.id] = v
                        continue
                    if isinstance(stmt, ast.Expr) and isinstance(stmt.value, ast.Call):
                        c = stmt.value
                        if (
                            name(c.func) == "play"
                            and isinstance(c.func, ast.Attribute)
                            and any(
                                name(v) == "self" and name(c.func.value) == param.arg
                                for param, v in zip(fn.args.args, call.args)
                            )
                        ):
                            d = int(
                                bounded(round(num(arg(c, "run_time")) * 60), 1, 36000)
                            )
                            for anim in c.args:
                                animate(anim, time, d, ease(c))
                            time += d
                            continue
                        if (
                            isinstance(c.func, ast.Attribute)
                            and name(c.func) == "add"
                            and name(c.func.value) in objects
                        ):
                            for child in c.args:
                                group = objects[name(c.func.value)]
                                group.extend(resolve(child))
                                if len(group) > 150:
                                    raise ValueError("Group exceeds Studio limits")
                        else:
                            if (
                                isinstance(c.func, ast.Attribute)
                                and name(c.func.value) in objects
                            ):
                                resolve(c)
                            else:
                                warnings.add(name(c.func) or fn.name)
                        continue
                    if (
                        allow_loop
                        and isinstance(stmt, ast.For)
                        and (seq := iterations(stmt.iter)) is not None
                    ):
                        for value in seq:
                            if isinstance(stmt.target, ast.Tuple) and isinstance(
                                value, tuple
                            ):
                                env.update(
                                    {
                                        name(k): v
                                        for k, v in zip(stmt.target.elts, value)
                                    }
                                )
                            else:
                                env[name(stmt.target)] = value
                            block(stmt.body, False)
                        continue
                    warnings.add(fn.name)
                return []

            before = len(layers)
            result = block(fn.body, True)
            for child in layers[before:]:
                bindings[child["id"]] = {"expr": span(call), "indirect": True}
            for l in result:
                bindings[l["id"]] = {"expr": span(call), "indirect": len(result) != 1}
            return result
        finally:
            helper_calls.pop()
            env.clear()
            env.update(old_env)
            objects.clear()
            objects.update(old_objects)

    def resolve(n, label=""):
        if isinstance(n, ast.Name):
            return objects.get(n.id, [])
        if not isinstance(n, ast.Call):
            return []
        if len(layers) >= 150:
            raise ValueError("Scene exceeds Studio limits")
        f = name(n.func)
        if f in factories and isinstance(n.func, ast.Name):
            return factory(factories[f], n, label)
        if f == "always_redraw" and n.args:
            callback = n.args[0]
            try:
                for ref in ast.walk(callback):
                    if isinstance(ref, ast.Attribute) and ref.attr == "get_center":
                        target = objects.get(name(ref.value))
                        if target and len(target) == 1:
                            for axis in "xy":
                                track = "@" + name(ref.value) + "." + axis
                                centers[track] = (target[0], axis)
                                tracks.setdefault(track, dict(initial=0, segments=[]))
                drawing = Redraw(env, functions, tracks).compile(callback)
            except (
                ArithmeticError,
                AttributeError,
                IndexError,
                KeyError,
                RecursionError,
                TypeError,
                ValueError,
            ):
                warnings.add("Unsupported redraw: " + (label or str(n.lineno)))
                return []
            l = dict(
                id=prefix + str(len(layers)),
                kind="Line",
                name=label or "Redraw",
                color=drawing["shapes"][0]["color"],
                redraw=drawing,
                hidden=False,
                keys=[
                    dict(
                        frame=0,
                        x=640,
                        y=360,
                        angle=0,
                        size=180,
                        opacity=100,
                        ease="Smooth",
                    )
                ],
            )
            layers.append(l)
            bind(l, n)
            inline = isinstance(callback, ast.Lambda)
            bindings[l["id"]].update(
                callback=span(callback.body if inline else callback), inline=inline
            )
            return [l]
        if f in ("VGroup", "Group"):
            result = []
            for item in n.args:
                if isinstance(item, ast.Starred) and isinstance(
                    item.value, (ast.ListComp, ast.GeneratorExp)
                ):
                    comp = item.value
                    g = comp.generators[0]
                    if (
                        len(comp.generators) == 1
                        and not g.ifs
                        and isinstance(g.target, ast.Name)
                        and name(g.iter) in point_lists
                    ):
                        old = env.get(g.target.id)
                        for point in point_lists[name(g.iter)]:
                            env[g.target.id] = point
                            for child in resolve(comp.elt):
                                bindings[child["id"]]["indirect"] = True
                                result.append(child)
                        if old is None:
                            env.pop(g.target.id, None)
                        else:
                            env[g.target.id] = old
                        continue
                if isinstance(item, ast.Starred):
                    warnings.add("Dynamic group")
                result.extend(resolve(item))
                if len(result) > 150:
                    raise ValueError("Group exceeds Studio limits")
            for l in result:
                l.setdefault("groups", []).insert(0, label or "Group " + str(n.lineno))
            return result
        if (
            f == "plot_line_graph"
            and isinstance(n.func, ast.Attribute)
            and len(n.args) >= 2
        ):
            axes = objects.get(name(n.func.value))
            x, y = [val(v) for v in n.args[:2]]
            if (
                axes
                and axes[0]["id"] in grids
                and isinstance(x, (list, tuple))
                and isinstance(y, (list, tuple))
                and len(x) == len(y) >= 2
            ):
                row = [project(axes[0], u, v) for u, v in zip(x, y)]
                l = dict(
                    id=prefix + str(len(layers)),
                    kind="Line",
                    name=label or "Plot",
                    hidden=False,
                    color=color(arg(n, "line_color"), COLORS["YELLOW"]),
                    keys=[
                        dict(
                            frame=0,
                            x=640,
                            y=360,
                            size=180,
                            angle=0,
                            opacity=100,
                            ease="Smooth",
                        )
                    ],
                )
                geometry(l, [row])
                layers.append(l)
                bind(l, n)
                style = arg(n, "vertex_dot_style")
                if isinstance(style, ast.Dict):
                    opts = {val(k): v for k, v in zip(style.keys, style.values)}
                    decorations[l["id"]] = [
                        dict(
                            kind="Circle",
                            name="Vertex",
                            color=color(opts.get("color"), l["color"]),
                            x=640 + x * 90,
                            y=360 - y * 90,
                            size=num(opts.get("radius"), 0.08) * 180,
                        )
                        for x, y in row
                    ]
                return [l]
            warnings.add(f)
            return []
        if f == "plot" and isinstance(n.func, ast.Attribute) and n.args:
            axes = objects.get(name(n.func.value))
            if axes and axes[0]["id"] in grids:
                parent = axes[0]
                fn = n.args[0]
                formula = (
                    ast.unparse(fn.body if isinstance(fn, ast.Lambda) else fn)
                    .replace("np.", "")
                    .replace("math.", "")
                )
                if isinstance(fn, ast.Lambda) and fn.args.args:
                    formula = re.sub(
                        r"\b" + re.escape(fn.args.args[0].arg) + r"\b", "x", formula
                    )
                elif formula.isidentifier():
                    formula += "(x)"
                result = dict(
                    parent,
                    id=prefix + str(len(layers)),
                    kind="Graph",
                    name=label or "Plot",
                    math=dict(parent.get("math", {}), formula=formula),
                    color=color(arg(n, "color"), COLORS["BLUE"]),
                    keys=[dict(parent["keys"][-1])],
                )
                if "contours" in parent:
                    a, b, _, _ = grids[parent["id"]]
                    a, b, _ = samples(arg(n, "x_range", 1), (a, b, 1))
                    row = []
                    for i in range(121):
                        x = a + (b - a) * i / 120
                        if isinstance(fn, ast.Lambda) and fn.args.args:
                            y = scoped(fn.body, fn.args.args[0].arg, x)
                        elif name(fn) in ("exp", "sin", "cos"):
                            y = getattr(math, name(fn))(x)
                        else:
                            y = None
                        if not isinstance(y, (float, int)):
                            warnings.add("Dynamic plot")
                            return []
                        row.append(project(parent, x, y))
                    result.pop("math")
                    result["kind"] = "Line"
                    geometry(result, [row])
                bind(result, n)
                layers.append(result)
                return [result]
        if (
            f == "set_points_as_corners"
            and isinstance(n.func, ast.Attribute)
            and isinstance(n.func.value, ast.Call)
            and name(n.func.value.func) == "VMobject"
            and n.args
        ):
            points = point_lists.get(name(n.args[0]))
            if isinstance(n.args[0], (ast.List, ast.Tuple)):
                points = [vec(v) for v in n.args[0].elts]
            if points and len(points) >= 2:
                base = n.func.value
                l = dict(
                    id=prefix + str(len(layers)),
                    name=label or "Path",
                    kind="Line",
                    hidden=False,
                    color=color(arg(base, "color")),
                    strokeWidth=num(arg(base, "stroke_width"), 4) * 0.6,
                    keys=[
                        dict(
                            frame=0,
                            x=640,
                            y=360,
                            size=180,
                            angle=0,
                            opacity=100,
                            ease="Smooth",
                        )
                    ],
                )
                geometry(l, [points])
                layers.append(l)
                bind(l, n)
                return [l]
        if f not in KINDS:
            if isinstance(n.func, ast.Attribute):
                result = resolve(n.func.value, label)
                if result and f == "arrange":
                    dx, dy = vec(arg(n, "direction", 0), (1, 0))
                    gap = num(arg(n, "buff", 1), 0.25) * 90
                    sizes = [
                        l["keys"][-1]["size"] * (l.get("aspect", 1) if dy else 1)
                        for l in result
                    ]
                    pos = -(sum(sizes) + gap * (len(sizes) - 1)) / 2
                    for l, size in zip(result, sizes):
                        l["keys"][-1].update(
                            x=640 + dx * (pos + size / 2), y=360 - dy * (pos + size / 2)
                        )
                        pos += size + gap
                        bindings[l["id"]]["indirect"] = True
                    return result
                if len(result) > 1 and f == "move_to":
                    x, y = vec(arg(n, "point_or_mobject", 0))
                    keys = [l["keys"][-1] for l in result]
                    cx = sum(k["x"] for k in keys) / len(keys)
                    cy = sum(k["y"] for k in keys) / len(keys)
                    for k in keys:
                        k.update(
                            x=k["x"] + 640 + x * 90 - cx, y=k["y"] + 360 - y * 90 - cy
                        )
                    return result
                for l in result:
                    apply(l["keys"][-1], n, l)
                    binding = bindings.get(l["id"])
                    if binding and binding["expr"][0] == span(n)[0]:
                        binding["expr"] = span(n)
                        if (
                            f in ("set_color", "set_fill", "set_stroke")
                            and (ink := arg(n, "color", 0)) is not None
                        ):
                            binding["color"] = span(ink)
                    elif binding:
                        binding["indirect"] = True
                if result:
                    return result
            warnings.add(f or "Expression")
            return []
        kind = KINDS[f]
        size = 180
        first = arg(n, "text", 0)
        text = label or f
        m = None
        if kind == "Text" or kind == "Equation":
            value = "".join(str(val(v, "")) for v in n.args) or str(val(first, ""))
            if not value:
                warnings.add("Dynamic text")
                return []
            if kind == "Text":
                text = value[:80]
            else:
                m = dict(formula=value)
            font = num(arg(n, "font_size"), 48)
            weight = arg(n, "weight")
            bold = name(weight) == "BOLD" or val(weight) == "BOLD"
            if kind == "Text":
                size = bounded(len(value) * font * (0.61 if bold else 0.578), 2, 2400)
                height = font * (0.88 if bold else 1.1)
            else:
                plain = re.sub(r"\\[a-zA-Z]+|[{}_^]", "", value)
                size = bounded(
                    (len(plain) * 0.44 + value.count("\\frac") * 0.8) * font, 36, 1500
                )
                height = font * (2.4 if "\\frac" in value or "\\sum" in value else 1.1)
        elif f in ("Circle", "Dot"):
            size = (
                num(
                    arg(n, "radius", 0 if f == "Circle" else 1),
                    1 if f == "Circle" else 0.08,
                )
                * 180
            )
        elif f == "Square":
            size = num(arg(n, "side_length", 0), 2) * 90
        elif kind in ("Rectangle", "Ellipse"):
            size = num(arg(n, "width"), 4) * 90
        elif kind == "Axes":
            size = num(arg(n, "x_length"), 10) * 90

            def limit(axis, d):
                pair = val(arg(n, axis))
                if not isinstance(pair, tuple):
                    return d

                return max(map(abs, pair))

            m = dict(horizontal=limit("x_range", 5), vertical=limit("y_range", 3))
        elif kind == "Vector":
            x, y = vec(arg(n, "direction", 0), (1, 0))
            m = dict(horizontal=x, vertical=y)
            size = 450
        k = dict(
            frame=0,
            x=640,
            y=360,
            size=bounded(size, 2, 2560),
            angle=0,
            opacity=100,
            ease="Smooth",
        )
        if f == "Dot":
            first = arg(n, "point", 0)
        if f == "Dot" and first:
            x, y = vec(first)
            k.update(x=640 + x * 90, y=360 - y * 90)
        if f in ("Line", "Arrow", "DashedLine", "DoubleArrow"):
            x, y = vec(arg(n, "start", 0), (-1, 0))
            u, v = vec(arg(n, "end", 1), (1, 0))
            k.update(
                x=640 + 45 * (u + x),
                y=360 - 45 * (v + y),
                angle=-math.degrees(math.atan2(v - y, u - x)) or 0,
                size=max(2, 90 * math.hypot(v - y, u - x)),
            )
        l = dict(
            id=prefix + str(len(layers)),
            name=text,
            kind=kind,
            color=color(
                arg(n, "color") or arg(n, "stroke_color") or arg(n, "fill_color"),
                {
                    "Circle": COLORS["RED"],
                    "Square": COLORS["GREEN"],
                    "Triangle": COLORS["BLUE"],
                }.get(f, "#ffffff"),
            ),
            hidden=False,
            keys=[k],
        )
        if kind in ("Text", "Equation"):
            l["aspect"] = height / size
            if kind == "Text":
                l["bold"] = bold
        if kind == "Line":
            l["strokeWidth"] = num(arg(n, "stroke_width"), 4) * 0.6
            l["aspect"] = max(10, l["strokeWidth"]) / k["size"]
        if m:
            l["math"] = m
        if kind == "Axes":
            xr = samples(arg(n, "x_range", 0), (-7, 7, 1))
            yr = samples(arg(n, "y_range", 1), (-4, 4, 1))
            a, b, _ = xr
            c, d, _ = yr
            grids[l["id"]] = (a, b, c, d)
            l["aspect"] = num(arg(n, "y_length"), 6) / max(0.01, size / 90)
            if f != "Axes" or a != -b or c != -d:
                l.pop("math")
                l["kind"] = "Line"
                if f != "Axes":
                    k["size"] = num(arg(n, "x_length"), b - a) * 90
                    l["aspect"] = (
                        num(arg(n, "y_length"), d - c) * 90 / max(2, k["size"])
                    )

                def xy(x, y):
                    return project(l, x, y)

                rows = [
                    [xy(a, bounded(0, c, d)), xy(b, bounded(0, c, d))],
                    [xy(bounded(0, a, b), c), xy(bounded(0, a, b), d)],
                ]
                if f != "Axes":
                    rows.extend([xy(x, c), xy(x, d)] for x in ticks(xr) if x)
                    rows.extend([xy(a, y), xy(b, y)] for y in ticks(yr) if y)
                    l["strokeWidth"] = 1
                    l["color"] = color(arg(n, "color"), "#557799")
                else:
                    rows.extend(
                        [
                            xy(x, bounded(-0.01 * (d - c), c, d)),
                            xy(x, bounded(0.01 * (d - c), c, d)),
                        ]
                        for x in ticks(xr)
                        if x
                    )
                    rows.extend(
                        [
                            xy(bounded(-0.006 * (b - a), a, b), y),
                            xy(bounded(0.006 * (b - a), a, b), y),
                        ]
                        for y in ticks(yr)
                        if y
                    )
                geometry(l, rows)

        if f in ("Circle", "Square", "Triangle", "Rectangle", "Ellipse", "Star"):
            l["fillAlpha"] = bounded(num(arg(n, "fill_opacity"), 0), 0, 1)
        if f in (
            "Polygon",
            "Polygram",
            "RegularPolygon",
            "Star",
            "Triangle",
            "Rectangle",
            "RoundedRectangle",
            "Ellipse",
            "Arc",
            "Sector",
            "CubicBezier",
            "ArrowVectorField",
            "DashedLine",
            "DoubleArrow",
        ):
            rows = []
            closed = True

            def polar(r, a):
                return r * math.cos(a), r * math.sin(a)

            if f in ("Polygon", "Polygram"):
                args = (
                    n.args
                    if f == "Polygon"
                    else (
                        n.args[0].elts
                        if len(n.args) == 1
                        and isinstance(n.args[0], (ast.List, ast.Tuple))
                        else []
                    )
                )
                if len(args) < 3:
                    warnings.add("Dynamic polygon")
                    return []
                rows = [[vec(v) for v in args]]
            elif f in ("RegularPolygon", "Triangle", "Star"):
                count = int(
                    bounded(num(arg(n, "n", 0), 5 if f == "Star" else 3), 3, 128)
                )
                r = num(arg(n, "outer_radius" if f == "Star" else "radius"), 1)
                start = num(
                    arg(n, "start_angle"),
                    math.pi / 2 if count % 2 or f == "Star" else 0,
                )
                if f == "Star":
                    inner = num(
                        arg(n, "inner_radius"),
                        r * math.cos(2 * math.pi / count) / math.cos(math.pi / count),
                    )
                    count *= 2
                else:
                    l["kind"] = {3: "Triangle", 5: "Pentagon", 6: "Hexagon"}.get(
                        count, "Rectangle"
                    )
                rows = [
                    [
                        polar(
                            inner if f == "Star" and i % 2 else r,
                            start + math.tau * i / count,
                        )
                        for i in range(count)
                    ]
                ]
            elif f in ("Rectangle", "RoundedRectangle", "Ellipse"):
                w = (
                    num(
                        arg(
                            n,
                            "width",
                            0 if f == "Ellipse" else 2 if f == "Rectangle" else None,
                        ),
                        2 if f == "Ellipse" else 4,
                    )
                    / 2
                )
                h = (
                    num(
                        arg(n, "height", 1 if f != "RoundedRectangle" else None),
                        1 if f == "Ellipse" else 2,
                    )
                    / 2
                )
                if f == "Ellipse":
                    rows = [
                        [
                            (
                                w * math.cos(i * math.tau / 96),
                                h * math.sin(i * math.tau / 96),
                            )
                            for i in range(96)
                        ]
                    ]
                else:
                    r = (
                        min(w, h, num(arg(n, "corner_radius", 0), 0.5))
                        if f == "RoundedRectangle"
                        else 0
                    )
                    rows = [
                        [
                            (
                                x * (w - r) + r * math.cos((j + i / 12) * math.pi / 2),
                                y * (h - r) + r * math.sin((j + i / 12) * math.pi / 2),
                            )
                            for j, (x, y) in enumerate(
                                [(1, 1), (-1, 1), (-1, -1), (1, -1)]
                            )
                            for i in range(13 if r else 1)
                        ]
                    ]
            elif f in ("Arc", "Sector"):
                r = num(arg(n, "radius", 0))
                start = num(arg(n, "start_angle", 1 if f == "Arc" else None), 0)
                sweep = num(arg(n, "angle", 2 if f == "Arc" else None), math.pi / 2)
                cx, cy = vec(arg(n, "arc_center"))
                closed = f == "Sector"
                rows = [
                    ([(cx, cy)] if closed else [])
                    + [
                        (
                            cx + r * math.cos(start + sweep * i / 96),
                            cy + r * math.sin(start + sweep * i / 96),
                        )
                        for i in range(97)
                    ]
                ]
                if closed:
                    l["fillAlpha"] = num(arg(n, "fill_opacity"), 1)
            elif f == "CubicBezier" and len(n.args) == 4:
                closed = False
                control = [vec(v) for v in n.args]
                rows = [
                    [
                        tuple(
                            sum(
                                math.comb(3, j) * u**j * (1 - u) ** (3 - j) * v
                                for j, v in enumerate(axis)
                            )
                            for axis in zip(*control)
                        )
                        for u in (i / 64 for i in range(65))
                    ]
                ]
            elif (
                f == "ArrowVectorField"
                and n.args
                and isinstance(n.args[0], ast.Lambda)
                and n.args[0].args.args
            ):
                fn = n.args[0]
                closed = False
                xr = ticks(samples(arg(n, "x_range"), (-7, 7, 1)))
                yr = ticks(samples(arg(n, "y_range"), (-4, 4, 1)))
                if len(xr) * len(yr) > 512:
                    raise ValueError("Too many field vectors")
                palette = arg(n, "colors")
                colors = (
                    [bytes.fromhex(color(v)[1:]) for v in palette.elts]
                    if isinstance(palette, (ast.List, ast.Tuple))
                    else []
                )
                shades = []
                for x in xr:
                    for y in yr:
                        v = scoped(fn.body, fn.args.args[0].arg, (x, y))
                        if not isinstance(v, tuple):
                            warnings.add("Dynamic vector field")
                            return []
                        norm = math.hypot(*v)
                        if not norm:
                            continue
                        if len(colors) > 1:
                            pos = min(1, norm / 2) * (len(colors) - 1)
                            j = min(int(pos), len(colors) - 2)
                            shades.append(
                                "#"
                                + bytes(
                                    round(p + (q - p) * (pos - j))
                                    for p, q in zip(colors[j], colors[j + 1])
                                ).hex()
                            )
                        a, b = (z * 0.45 * math.tanh(norm / 2) / norm for z in v)
                        rows.append(
                            [
                                (x, y),
                                (x + a, y + b),
                                (x + 0.72 * a - 0.15 * b, y + 0.72 * b + 0.15 * a),
                                (x + a, y + b),
                                (x + 0.72 * a + 0.15 * b, y + 0.72 * b - 0.15 * a),
                            ]
                        )
                l.update(strokeWidth=1.6, color=color(arg(n, "color"), COLORS["TEAL"]))
                if shades and not arg(n, "color"):
                    l["contourColors"] = shades
                warnings.add("Vector field stagger approximated")
            elif f == "DashedLine":
                closed = False
                count = int(
                    bounded(
                        k["size"]
                        / 90
                        / max(0.001, num(arg(n, "dash_length"), 0.05))
                        * 0.5,
                        2,
                        256,
                    )
                )
                rows = [
                    [(i / count - 0.5, 0), ((i + 0.5) / count - 0.5, 0)]
                    for i in range(count)
                ]
            elif f == "DoubleArrow":
                rows = [
                    [
                        (-0.5, 0),
                        (-0.38, 0.06),
                        (-0.38, 0.016),
                        (0.38, 0.016),
                        (0.38, 0.06),
                        (0.5, 0),
                        (0.38, -0.06),
                        (0.38, -0.016),
                        (-0.38, -0.016),
                        (-0.38, -0.06),
                    ]
                ]
                l.update(fillAlpha=1, strokeWidth=0)
            if not rows:
                warnings.add(f)
                return []
            pose = dict(k)
            geometry(l, rows, closed)
            if "contours" in l:
                l["kind"] = {
                    "RoundedRectangle": "Rounded rectangle",
                    "DoubleArrow": "Double arrow",
                    "DashedLine": "Dashed line",
                    "Polygon": "Polygon",
                    "Polygram": "Polygon",
                    "Arc": "Arc",
                    "Sector": "Sector",
                    "CubicBezier": "Cubic Bézier",
                }.get(f, l["kind"])
            if f in ("DashedLine", "DoubleArrow"):
                k.update(pose)
        if "fillAlpha" in l or "contours" in l:
            l["fillAlpha"] = bounded(
                num(arg(n, "fill_opacity"), l.get("fillAlpha", 0)), 0, 1
            )
            if arg(n, "stroke_width") is not None:
                l["strokeWidth"] = bounded(num(arg(n, "stroke_width")) * 0.6, 0, 600)
        layers.append(l)
        bind(l, n)
        return [l]

    seen = set()

    def show(l, t):
        if l["id"] not in seen:
            seen.add(l["id"])
            l["keys"][0]["frame"] = t

    def key(l, t):
        if l["keys"][-1]["frame"] < t:
            l["keys"].append(dict(l["keys"][-1], frame=t))
        return l["keys"][-1]

    def ease(n, fallback="Smooth"):
        rate = name(arg(n, "rate_func"))
        if not rate:
            return fallback
        options = dict(
            linear="Linear",
            smooth="Smooth",
            ease_in_quad="Ease in",
            ease_out_quad="Ease out",
        )
        if rate not in options:
            warnings.add(rate)
        return options.get(rate, fallback)

    def animate(n, t, d, curve="Smooth"):

        if not isinstance(n, ast.Call):
            warnings.add("Animation")
            return
        f = name(n.func)
        curve = ease(n, curve)
        if f in ("AnimationGroup", "Succession", "LaggedStart"):
            if len(n.args) > 150:
                raise ValueError("Animation group exceeds Studio limits")
            lag = num(
                arg(n, "lag_ratio"),
                1 if f == "Succession" else 0.05 if f == "LaggedStart" else 0,
            )
            times = [duration(a) for a in n.args]
            factor = d / max(
                0.001,
                max([v + lag * sum(times[:i]) for i, v in enumerate(times)] or [1]),
            )
            for i, a in enumerate(n.args):
                delay = round(factor * sum(times[:i]) * lag)
                animate(a, t + delay, min(d - delay, round(factor * times[i])), curve)
            return
        if (
            f == "LaggedStartMap"
            and len(n.args) >= 2
            and name(n.args[0]) in ("GrowArrow", "Create", "FadeIn", "Write")
        ):
            for l in resolve(n.args[1]):
                show(l, t)
                l["intro"] = (
                    "Create" if name(n.args[0]) == "GrowArrow" else name(n.args[0])
                )
                key(l, t + d)
            return
        if (
            f == "ReplacementTransform"
            and len(n.args) == 2
            and isinstance(n.args[0], ast.Name)
            and len(objects.get(name(n.args[0]), [])) > 1
        ):
            old, new = resolve(n.args[0]), resolve(n.args[1])
            if new:
                warnings.add("Group replacement crossfade")
                for l in old:
                    key(l, t)
                    key(l, t + d)["opacity"] = 0
                for l in new:
                    show(l, t)
                    k = key(l, t)
                    key(l, t + d)
                    k["opacity"] = 0
                return
        if (
            f == "FadeOut"
            and len(n.args) == 1
            and isinstance(n.args[0], ast.Starred)
            and name(n.args[0].value) == "mobjects"
        ):
            for l in layers:
                if l["id"] in seen:
                    key(l, t)
                    key(l, t + d)["opacity"] = 0
            return
        chain = []
        b = n
        while (
            isinstance(b, ast.Call)
            and isinstance(b.func, ast.Attribute)
            and b.func.attr != "animate"
        ):
            chain.append(b)
            b = b.func.value
        if isinstance(b, ast.Call) and name(b.func) == "animate":
            curve = ease(b, curve)
            b = b.func
        if isinstance(b, ast.Attribute) and b.attr == "animate":
            tracker = tracks.get(name(b.value))
            if (
                tracker is not None
                and len(chain) == 1
                and name(chain[0].func) in ("set_value", "increment_value")
            ):
                segments = tracker["segments"]
                start = segments[-1][3] if segments else tracker["initial"]
                target = num(arg(chain[0], "value", 0), 0)
                if name(chain[0].func) == "increment_value":
                    target += start
                segments.append([t, t + d, start, target, curve])
                return
            affected = resolve(b.value)
            if not affected:
                warnings.add("Dynamic animation")
            for l in affected:
                show(l, t)
                key(l, t)["ease"] = curve
                k = key(l, t + d)
                k["ease"] = "Smooth"
                if l["id"] in bindings:
                    binding = bindings[l["id"]]
                    binding.setdefault("animations", {})[t + d] = [
                        offset(n.end_lineno, n.end_col_offset),
                        [name(c.func) for c in chain],
                    ]
                    if len(affected) != 1:
                        binding["indirect"] = True
                for c in reversed(chain):
                    apply(k, c, l)
            return
        for obj in n.args if f in ("FadeIn", "FadeOut") else n.args[:1]:
            found = resolve(obj)
            if not found:
                warnings.add(f)
            for l in found:
                show(l, t)
                key(l, t)["ease"] = curve
                if f in (
                    "Write",
                    "Create",
                    "DrawBorderThenFill",
                    "FadeIn",
                    "GrowFromCenter",
                ):
                    l["intro"] = f
                    key(l, t)
                    key(l, t + d)
                elif f in ("FadeOut", "Uncreate", "Unwrite"):
                    key(l, t)
                    key(l, t + d)["opacity"] = 0
                elif f == "MoveAlongPath" and len(n.args) > 1:
                    path = resolve(n.args[1])
                    if not path:
                        warnings.add(f)
                        continue
                    route = path[0]
                    a = route["keys"][-1]
                    points = route.get("contours", [[]])[0]
                    if not points and route["kind"] not in ("Circle", "Line"):
                        warnings.add(f)
                        continue
                    steps = min(d, 60)
                    for i in range(steps + 1):
                        u = i / steps
                        if curve == "Smooth":
                            u = u * u * (3 - 2 * u)
                        if points:
                            j = min(len(points) - 2, int(u * (len(points) - 1)))
                            v = u * (len(points) - 1) - j
                            x, y = (
                                b + (c - b) * v
                                for b, c in zip(points[j], points[j + 1])
                            )
                        elif route["kind"] == "Circle":
                            x, y = (
                                0.5 * math.cos(math.tau * u),
                                -0.5 * math.sin(math.tau * u),
                            )
                        else:
                            x, y = u - 0.5, 0
                        r = math.radians(a["angle"])
                        key(l, t + round(i * d / steps)).update(
                            x=a["x"] + a["size"] * (x * math.cos(r) - y * math.sin(r)),
                            y=a["y"] + a["size"] * (x * math.sin(r) + y * math.cos(r)),
                            ease="Linear",
                        )
                elif f == "Rotate" and arg(n, "about_point") is not None:
                    x, y = vec(arg(n, "about_point"))
                    x, y = 640 + 90 * x, 360 - 90 * y
                    a = dict(key(l, t))
                    dx, dy = a["x"] - x, a["y"] - y
                    steps = min(d, 60)
                    for i in range(steps + 1):
                        u = i / steps
                        if curve == "Smooth":
                            u = u * u * (3 - 2 * u)
                        r = -num(arg(n, "angle", 1), math.pi) * u
                        key(l, t + round(i * d / steps)).update(
                            x=x + dx * math.cos(r) - dy * math.sin(r),
                            y=y + dx * math.sin(r) + dy * math.cos(r),
                            angle=a["angle"] + math.degrees(r),
                            ease="Linear",
                        )
                elif f == "Rotate":
                    key(l, t)
                    key(l, t + d)["angle"] -= (
                        num(arg(n, "angle", 1), math.pi) * 180 / math.pi
                    )
                elif (
                    f in ("Transform", "ReplacementTransform", "TransformMatchingTex")
                    and len(n.args) > 1
                ):
                    dest = resolve(n.args[1])
                    if not dest or dest[0]["kind"] != l["kind"]:
                        warnings.add(f)
                        continue
                    target = dest[0]
                    a = key(l, t)
                    if "math" in l:
                        a["math"] = l["math"]
                    k = key(l, t + d)
                    k.update(dict(target["keys"][0], frame=t + d))
                    if "math" in target:
                        k["math"] = target["math"]
                else:
                    warnings.add(f)

    def duration(a):
        if not isinstance(a, ast.Call):
            return 1
        if arg(a, "run_time") is not None:
            return num(arg(a, "run_time"))
        if name(a.func) == "Succession":
            return sum(duration(item) for item in a.args)
        if name(a.func) in ("AnimationGroup", "LaggedStart"):
            lag = num(
                arg(a, "lag_ratio"), 0 if name(a.func) == "AnimationGroup" else 0.05
            )
            if len(a.args) > 150:
                raise ValueError("Animation group exceeds Studio limits")
            times = [duration(item) for item in a.args]
            return max([t + lag * sum(times[:i]) for i, t in enumerate(times)] or [1])
        while isinstance(a, ast.Call) and isinstance(a.func, ast.Attribute):
            if a.func.attr == "animate":
                return num(arg(a, "run_time"))
            a = a.func.value
        return 1

    for stmt in [*tree.body, *body]:
        if isinstance(stmt, (ast.Assign, ast.AnnAssign)):
            target = stmt.targets[0] if isinstance(stmt, ast.Assign) else stmt.target
            if name(target) == "background_color":
                bg = color(stmt.value, bg)
                if stmt in body:
                    plan["background"] = span(stmt.value)
                continue
            if not isinstance(target, ast.Name):
                if stmt in body:
                    warnings.add("Assignment")
                continue
            if (
                isinstance(stmt.value, ast.Call)
                and name(stmt.value.func) == "ValueTracker"
            ):
                tracks[target.id] = dict(
                    initial=num(arg(stmt.value, "value", 0), 0), segments=[]
                )
                continue
            if isinstance(stmt.value, ast.ListComp):
                comp = stmt.value
                g = comp.generators[0]
                if (
                    len(comp.generators) == 1
                    and not g.ifs
                    and isinstance(g.target, ast.Name)
                    and isinstance(g.iter, ast.Call)
                    and name(g.iter.func) == "range"
                    and len(g.iter.args) in (1, 2, 3)
                ):
                    seq = range(*(int(num(a)) for a in g.iter.args))
                    if 0 < len(seq) <= 150:
                        points = [scoped(comp.elt, g.target.id, i) for i in seq]
                        if all(isinstance(p, tuple) for p in points):
                            point_lists[target.id] = points
                            continue
                warnings.add("Dynamic list")
                continue
            v = val(stmt.value)
            if v is not None:
                env[target.id] = v
                if stmt in body:
                    node = stmt.value
                    if isinstance(node, ast.Call) and node.args:
                        node = node.args[0]
                    if isinstance(node, (ast.Tuple, ast.List)):
                        for axis, item in zip("XY", node.elts):
                            parameter(target.id + " " + axis, item)
                    elif isinstance(node, (ast.Constant, ast.UnaryOp)):
                        parameter(target.id, node)
            elif stmt in body:
                objects[target.id] = resolve(stmt.value, target.id)
        elif (
            stmt in body
            and isinstance(stmt, ast.Expr)
            and isinstance(stmt.value, ast.Call)
        ):
            c = stmt.value
            f = name(c.func)
            if f == "wait":
                time += round(num(arg(c, "duration", 0)) * 60)
            elif f == "play":
                if arg(c, "run_time") is not None and any(
                    isinstance(v, ast.Name) and v.id in tracks for v in ast.walk(c)
                ):
                    parameter("Duration (s)", arg(c, "run_time"))
                durations = [
                    bounded(round(num(arg(c, "run_time"), duration(a)) * 60), 1, 36000)
                    for a in c.args
                ]
                for a, d in zip(c.args, durations):
                    animate(a, time, d, ease(c))
                time += max(durations, default=60)
            elif f in ("add", "remove"):
                for a in c.args:
                    found = resolve(a)
                    if not found:
                        warnings.add("Dynamic object")
                    for l in found:
                        show(l, time)
                        if f == "remove":
                            key(l, time)["opacity"] = 0
            else:
                resolve(c)
        elif stmt in body and not isinstance(stmt, (ast.Pass, ast.FunctionDef)):
            warnings.add(
                "Control flow"
                if isinstance(stmt, (ast.For, ast.While, ast.If))
                else type(stmt).__name__
            )
    if time < 0 or time > 36000 or len(layers) > 150:
        raise ValueError("Scene exceeds Studio limits")
    for track, (target, axis) in centers.items():

        def coord(k):
            return (k["x"] - 640) / 90 if axis == "x" else (360 - k["y"]) / 90

        keys = target["keys"]
        tracks[track].update(
            initial=coord(keys[0]),
            segments=[
                [a["frame"], b["frame"], coord(a), coord(b), a["ease"]]
                for a, b in zip(keys, keys[1:])
            ],
        )
    visible = [l for l in layers if l["id"] in seen]
    if layers and not visible:
        warnings.add("Objects missing self.add or self.play")
    visible = visible or layers
    # Labels and markers inherit the parent pose and timeline. Editing their
    # individual constructors would overwrite a shared Python expression.
    for parent in list(visible):
        base = parent["keys"][0]
        marks = decorations.get(parent["id"], [])
        if len(visible) + len(marks) > 150:
            warnings.add("Too many axis labels")
            continue
        for i, mark in enumerate(marks):
            dx, dy = mark.pop("x") - base["x"], mark.pop("y") - base["y"]
            size = mark.pop("size")
            keys = []
            for k in parent["keys"]:
                r = math.radians(k["angle"] - base["angle"])
                scale = k["size"] / max(2, base["size"])
                keys.append(
                    dict(
                        k,
                        x=k["x"] + scale * (dx * math.cos(r) - dy * math.sin(r)),
                        y=k["y"] + scale * (dx * math.sin(r) + dy * math.cos(r)),
                        size=size * scale,
                    )
                )
            child = dict(
                mark, id=parent["id"] + "_mark" + str(i), keys=keys, hidden=False
            )
            if "intro" in parent:
                child["intro"] = "FadeIn"
            visible.append(child)
    visible.sort(key=lambda l: z_order.get(l["id"], 0))
    for l in visible:
        if "redraw" in l:
            plan["parameters"] = parameters
            for t in sorted(
                {
                    frame
                    for track in l["redraw"]["tracks"].values()
                    for seg in track["segments"]
                    for frame in seg[:2]
                }
            ):
                key(l, t)
    if functions and "parameters" not in plan:
        warnings.add("FunctionDef")
    if "managedBoard" in plan:
        if time:
            warnings.add("Additional animation timing")
        visible = data["layers"] + visible
        time = max(time, data["end"])
    # Keep arbitrary plugin Python authoritative. Offer direct edits to literal
    # arguments only, using the same UTF-16 source spans as mapped layers.
    if not managed and (not visible and warnings or any(
        module.startswith(("manim_", "chanim"))
        for node in ast.walk(tree) if isinstance(node, (ast.ImportFrom, ast.Import))
        for module in ([node.module or ""] if isinstance(node, ast.ImportFrom)
                       else [a.name for a in node.names])
    )):
        controls = []
        positions = {
            "Convolutional2DLayer": ["Feature maps", "Map size", "Filter size", "Cell width", "Filter spacing"],
            "FeedForwardLayer": ["Nodes"],
            "wait": ["Duration (s)"],
            "scale": ["Scale"],
            "rotate": ["Angle"],
            "set_opacity": ["Opacity"],
            "set_color": ["Color"],
            "BohrAtom": ["Electrons", "Protons", "Neutrons"],
        }
        def control(group, label, node):
            if len(controls) >= 150:
                return
            if isinstance(node, (ast.Tuple, ast.List)):
                for i, child in enumerate(node.elts[:16]):
                    if not isinstance(child, (ast.Tuple, ast.List)):
                        control(group, label + " " + str(i+1), child)
                return
            if not isinstance(node, (ast.Constant, ast.UnaryOp)):
                return
            try:
                value = ast.literal_eval(node)
            except (ValueError, TypeError):
                return
            if (type(value) in (int, float) and abs(value) <= 1e7 or
                isinstance(value, str) and re.fullmatch("#[0-9A-Fa-f]{6}", value)):
                controls.append(dict(group=group, name=label, value=value, span=span(node)))

        seen = {}
        groups = {}
        for node in sorted(ast.walk(method), key=lambda n: (getattr(n,"lineno",0),getattr(n,"col_offset",0))):
            if isinstance(node, ast.Assign) and len(node.targets)==1 and isinstance(node.targets[0],ast.Name):
                control("Variables", node.targets[0].id, node.value)
            if not isinstance(node, ast.Call):
                continue
            if lines[node.lineno-1].rstrip().endswith(("# Kinet position", "# Kinet edges", "# Kinet motion")):
                continue
            kind = name(node.func)
            if not kind:
                continue
            seen[kind] = seen.get(kind,0)+1
            group = kind + (" " + str(seen[kind]) if seen[kind]>1 else "")
            groups[node] = group
            if (kind == "play" and isinstance(node.func, ast.Attribute)
                and name(node.func.value)=="self" and node.args
                and not any(k.arg in ("run_time", None) for k in node.keywords)
                and not isinstance(node.args[-1], ast.GeneratorExp)):
                # Insert after the final expression, before a trailing comma or comment.
                last = node.keywords[-1].value if node.keywords else node.args[-1]
                # A parenthesized expression can end before its closing brackets.
                # Only offer insertion when the suffix is unambiguous.
                if last.end_lineno == node.end_lineno:
                    line = lines[last.end_lineno-1].encode()
                    suffix = line[last.end_col_offset:node.end_col_offset]
                    if re.fullmatch(rb"\s*,?\s*\)",suffix):
                        pos = span(last)[1]
                        controls.append(dict(group=group, name="Run time (s)", span=[pos,pos], value=0, insertDuration=True))
            labels = positions.get(kind, [])
            for i, item in enumerate(node.args):
                control(group, labels[i] if i<len(labels) else f"Argument {i+1}", item)
            for kw in node.keywords:
                if kw.arg:
                    control(group, "Run time (s)" if kw.arg=="run_time" else kw.arg.replace("_"," ").capitalize(), kw.value)
        plan["controls"] = controls
        plan["layout"] = plugin_layout(tree, method, lines, offset, groups, val)
    return dict(
        scene=scene.name,
        board=dict(end=max(1, time or 240), bg=bg, layers=visible),
        warnings=sorted(warnings),
        plan=plan,
    )


if __name__ == "__main__":
    try:
        print(json.dumps(inspect(**json.load(sys.stdin)), allow_nan=False))
    except Exception as e:
        print(json.dumps(dict(error=str(e))))
