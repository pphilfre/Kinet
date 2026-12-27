import unittest
from runner.inspect_scene import inspect

class ImportTests(unittest.TestCase):
    def read(self, code):
        return inspect('from manim import *\nclass Study(Scene):\n def construct(self):\n  '+'\n  '.join(code.splitlines()))['board']
    def test_timing(self):
        b=self.read('''label=Text("Title")
c=Circle().shift(LEFT)
self.play(Write(label), Create(c),run_time=2)
self.wait(.5)
self.play(c.animate(run_time=1.5).shift(RIGHT*2))''')
        self.assertEqual(b['end'],240)
        self.assertEqual(b['layers'][1]['keys'][-1]['x'],730)
        self.assertEqual([k['frame'] for k in b['layers'][1]['keys']],[0,120,150,240])
    def test_groups(self):
        b=self.read('''a=Circle()
b=Square()
pair=VGroup(a,b)
self.add(pair)
self.play(Succession(FadeOut(a,run_time=2),FadeOut(b)))''')
        self.assertEqual(b['end'],180)
        self.assertEqual(b['layers'][0]['groups'],['pair'])
        self.assertEqual(b['layers'][0]['keys'][-1]['frame'],120)
    def test_graph(self):
        b=self.read('''axes=Axes()
plot=axes.plot(lambda u: np.sin(u))
self.play(Create(plot))''')
        self.assertEqual(b['layers'][0]['math']['formula'],'sin(x)')
    def test_no_execution(self):
        b=self.read('''raise Exception("do not run")
self.add(MathTex("x"))''')
        self.assertEqual(b['layers'][0]['math']['formula'],'x')
if __name__=='__main__':unittest.main()
