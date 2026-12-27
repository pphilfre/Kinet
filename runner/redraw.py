"""Lower a bounded subset of redraw helpers to numeric instructions and SVG primitives.

No project imports, eval, or Python callbacks. Unroll constant ranges once and
represent a linspace loop by a single path expression over a sample index.
"""

import ast
import operator
import re
from typing import NamedTuple


class Ref(NamedTuple):
    index: int


class Samples(NamedTuple):
    value: Ref
    count: int


OPS = {
    ast.Add: ("+", operator.add),
    ast.Sub: ("-", operator.sub),
    ast.Mult: ("*", operator.mul),
    ast.Div: ("/", operator.truediv),
}


def check(condition):
    if not condition:
        raise ValueError("unsupported redraw expression")


class Redraw:
    def __init__(self, constants, functions, tracks):
        self.env = {k: list(v) if type(v) is tuple else v for k, v in constants.items()}
        self.functions = functions
        self.tracks = tracks
        self.used = {}
        self.ops = []
        self.budget = 20000
        self.samples = 0

    def emit(self, *op):
        check(len(self.ops) < 2048)
        self.ops.append(op)
        return Ref(len(self.ops) - 1)

    def reg(self, v):
        if isinstance(v, Ref):
            return v.index
        check(type(v) in (int, float) and abs(v) <= 1e8)
        return self.emit("num", v).index

    def calc(self, kind, a, b):
        self.budget -= 1
        check(self.budget > 0)
        if isinstance(a, list) or isinstance(b, list):
            check(
                (not isinstance(a, list) or len(a) <= 3)
                and (not isinstance(b, list) or len(b) <= 3)
            )
            if isinstance(a, list) and isinstance(b, list):
                return [self.calc(kind, x, y) for x, y in zip(a, b)]
            if isinstance(a, list):
                return [self.calc(kind, x, b) for x in a]
            return [self.calc(kind, a, x) for x in b]
        name, op = OPS[kind]
        if type(a) in (int, float) and type(b) in (int, float):
            check(abs(a) <= 1e8 and abs(b) <= 1e8)
            return op(a, b)
        return self.emit(name, self.reg(a), self.reg(b))

    def point(self, v):
        check(isinstance(v, list) and 2 <= len(v) <= 3)
        return [self.reg(x) for x in v[:2]]

    def helper(self, name, args):
        fn = self.functions[name]
        check(len(fn.args.args) == len(args) and not fn.decorator_list)
        scope = dict(self.env)
        scope.update({a.arg: v for a, v in zip(fn.args.args, args)})
        return self.block(fn.body, scope)

    def block(self, body, scope):
        for n in body:
            if (
                isinstance(n, ast.Assign)
                and len(n.targets) == 1
                and isinstance(n.targets[0], ast.Name)
            ):
                scope[n.targets[0].id] = self.expr(n.value, scope)
            elif isinstance(n, ast.Expr):
                self.expr(n.value, scope)
            elif (
                isinstance(n, ast.For)
                and isinstance(n.target, ast.Name)
                and not n.orelse
            ):
                seq = self.expr(n.iter, scope)
                if isinstance(seq, Samples):
                    check(not self.samples)
                    self.samples = seq.count
                    seq = [seq.value]
                check(isinstance(seq, (range, list)) and len(seq) <= 512)
                for i in seq:
                    self.budget -= 1
                    check(self.budget > 0)
                    scope[n.target.id] = i
                    self.block(n.body, scope)
            elif isinstance(n, ast.Return):
                return self.expr(n.value, scope)
            else:
                raise ValueError("unsupported helper statement")

    def expr(self, n, scope):
        self.budget -= 1
        check(self.budget > 0)
        if isinstance(n, ast.Name):
            return scope[n.id]
        if isinstance(n, ast.Constant) and type(n.value) in (float, int, str):
            return n.value
        if isinstance(n, (ast.List, ast.Tuple)):
            check(len(n.elts) <= 512)
            return [self.expr(x, scope) for x in n.elts]
        if isinstance(n, ast.Subscript):
            a, i = self.expr(n.value, scope), self.expr(n.slice, scope)
            check(isinstance(a, list) and type(i) is int)
            return a[i]
        if isinstance(n, ast.BinOp):
            return self.calc(
                type(n.op), self.expr(n.left, scope), self.expr(n.right, scope)
            )
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, ast.USub):
            return self.calc(ast.Mult, -1, self.expr(n.operand, scope))
        if isinstance(n, ast.GeneratorExp) and len(n.generators) == 1:
            g = n.generators[0]
            check(isinstance(g.target, ast.Name) and not g.ifs)
            seq = self.expr(g.iter, scope)
            check(isinstance(seq, range) and len(seq) <= 512)
            return [self.expr(n.elt, {**scope, g.target.id: i}) for i in seq]
        if (
            isinstance(n, ast.Attribute)
            and isinstance(n.value, ast.Name)
            and n.value.id in ("m", "manim", "manimgx")
        ):
            return scope[n.attr]
        check(isinstance(n, ast.Call))
        f = n.func
        name = f.id if isinstance(f, ast.Name) else f.attr
        args = [self.expr(a, scope) for a in n.args]
        kw = {k.arg: self.expr(k.value, scope) for k in n.keywords}
        if (
            name == "get_center"
            and isinstance(f, ast.Attribute)
            and isinstance(f.value, ast.Name)
        ):
            point = []
            for axis in "xy":
                key = "@" + f.value.id + "." + axis
                self.used[key] = self.tracks[key]
                point.append(self.emit("tracker", key))
            return point
        if name == "get_value" and isinstance(f.value, ast.Name):
            key = f.value.id
            self.used[key] = self.tracks[key]
            return self.emit("tracker", key)
        if isinstance(f, ast.Name) and name in self.functions:
            return self.helper(name, args)
        if name == "range":
            check(all(type(a) is int and abs(a) < 1e6 for a in args))
            return range(*args)
        if name == "linspace":
            size = args[2] if len(args) > 2 else kw.get("num", 50)
            check(type(size) is int and 2 <= size <= 1024)
            return Samples(
                self.emit("sample", self.reg(args[0]), self.reg(args[1])), size
            )
        if name == "sum":
            total = 0
            for v in args[0]:
                total = self.calc(ast.Add, total, v)
            return total
        if name in ("min", "max") and len(args) == 2:
            return self.emit(name, self.reg(args[0]), self.reg(args[1]))
        if name in ("sin", "cos", "tan", "sqrt", "abs"):
            return self.emit(name, self.reg(args[0]))
        if name in ("array", "asarray"):
            return args[0]
        if name in ("Group", "VGroup"):
            return dict(kind="group", children=args)
        if name in ("Circle", "Dot", "Line", "DashedLine", "VMobject"):
            ink = kw.get("color", "#ffffff")
            check(isinstance(ink, str) and re.fullmatch("#[a-fA-F0-9]{6}", ink))
            shape = dict(
                kind=name, color=ink, width=float(kw.get("stroke_width", 4)) * 0.6
            )
            if name in ("Circle", "Dot"):
                shape.update(
                    center=self.point(
                        kw.get("point", args[0] if name == "Dot" and args else [0, 0])
                    ),
                    radius=self.reg(
                        kw.get(
                            "radius", 0.08 if name == "Dot" else args[0] if args else 1
                        )
                    ),
                    fill=float(kw.get("fill_opacity", 1 if name == "Dot" else 0)),
                )
            elif name in ("Line", "DashedLine"):
                shape.update(
                    start=self.point(kw["start"] if "start" in kw else args[0]),
                    end=self.point(kw["end"] if "end" in kw else args[1]),
                    dash=float(kw.get("dash_length", 0.05)),
                )
            return shape
        obj = self.expr(f.value, scope)
        if name == "copy" and isinstance(obj, list):
            return obj.copy()
        if name == "append" and isinstance(obj, list) and len(obj) < 512:
            obj.append(args[0])
            return
        check(isinstance(obj, dict))
        if name == "add" and obj["kind"] == "group":
            check(len(obj["children"]) + len(args) <= 256)
            obj["children"].extend(args)
        elif name == "move_to" and obj["kind"] in ("Circle", "Dot"):
            obj["center"] = self.point(args[0])
        elif name == "set_points_as_corners" and obj["kind"] == "VMobject":
            check(self.samples and len(args[0]) == 1)
            obj.update(point=self.point(args[0][0]), samples=self.samples)
        elif name in ("shift", "rotate", "scale", "set_color", "set_opacity"):
            if name == "shift":
                value = self.point(args[0])
            elif name == "set_color":
                value = args[0]
                check(isinstance(value, str) and re.fullmatch("#[a-fA-F0-9]{6}", value))
            else:
                value = self.reg(args[0])
            obj.setdefault("changes", []).append(
                [
                    name,
                    value,
                    self.point(kw["about_point"]) if "about_point" in kw else None,
                ]
            )
        else:
            raise ValueError(name)
        return obj

    def compile(self, fn):
        if isinstance(fn, ast.Name):
            result = self.helper(fn.id, [])
        elif isinstance(fn, ast.Lambda):
            result = self.expr(fn.body, self.env)
        else:
            raise ValueError("redraw callback")
        shapes = []

        def flatten(obj, changes, depth=0):
            check(isinstance(obj, dict) and depth < 8 and len(shapes) < 256)
            changes = obj.get("changes", []) + changes
            if obj["kind"] == "group":
                for child in obj["children"]:
                    flatten(child, changes, depth + 1)
            else:
                check(obj["kind"] != "VMobject" or "point" in obj)
                shapes.append({**obj, "changes": changes})

        flatten(result, [])
        check(
            shapes and sum(s.get("samples", 1) for s in shapes) * len(self.ops) < 300000
        )
        return dict(ops=self.ops, tracks=self.used, shapes=shapes)
