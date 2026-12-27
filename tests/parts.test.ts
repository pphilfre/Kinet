import {test} from "node:test";
import assert from "node:assert/strict";
import {parts,simplify,neutral} from "../src/parts";
import {compile,decode,layer} from "../src/motion";
import {mathKey,tween} from "../src/mathTimeline";

test("nested fractions and scripts keep independent symbol groups",()=>{
 const layout=parts("\\frac{ x^{2}+y_{3} }{x}");
 assert.deepEqual(layout.atoms.map(a=>a.text),["x","2","+","y","3","x"]);
 assert.deepEqual(layout.groups.find(g=>g.role==="Numerator")?.ids,[0,1,2,3,4]);
 assert.equal(layout.atoms[1].role,"Exponent");
 assert.equal(layout.atoms[4].role,"Subscript");
 assert.equal(layout.atoms[5].role,"Denominator");
 assert.throws(()=>parts("\\htmlData{part=5}{x}"));
});
test("selected offsets interpolate without changing duplicate symbols",()=>{
 const formula="\\frac{x^2}{x}";
 const l=layer("Equation","#ffffff");
 l.math={formula,parts:{}};
 const moved=mathKey(l,60,{formula,parts:{1:{...neutral,x:.25,opacity:.4}}});
 const board={end:120,bg:"#112233",layers:[moved]};
 assert.deepEqual(decode(compile(board)),board);
 const m=tween(moved,30).m;
 assert.equal(m.parts?.[1].x,.125);
 assert.equal(m.parts?.[1].opacity,.7);
 assert.equal(m.parts?.[2],undefined);
 assert.throws(()=>mathKey(l,60,{formula,parts:{9:neutral}}));
});
test("simplification gives one exact step and declines unknown domains",()=>{
 assert.equal(simplify("\\frac{2^{3}}{2}=4"),"\\frac{8}{2}=4");
 assert.equal(simplify("\\frac{8}{2}=4"),"4=4");
 assert.equal(simplify("\\frac{6}{4}"),"\\frac{3}{2}");
 assert.equal(simplify("2x+3x"),"5x");
 assert.equal(simplify("\\frac{x}{x}"),undefined);
 assert.equal(simplify("\\frac{2}{0}"),undefined);
});
