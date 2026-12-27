import subprocess,json,tempfile,pathlib,time,ctypes
root=pathlib.Path.cwd()
for engine,encoder in [('gx','libx264'),('take','libx264'),('take','h264_nvenc')]:
 with tempfile.TemporaryDirectory() as d:
  req=dict(engine=engine,encoder=encoder,temporary=True,path='demo.py',scene='Motion',q='l',fps=15,work=dict(files=[dict(path='demo.py',source=(root/'tests/fixtures/fourier.py').read_text(encoding='utf8'))]))
  t=time.perf_counter()
  p=subprocess.Popen([root/'src-tauri/gx/python.exe','-B','-X','utf8',root/'runner/render.py'],cwd=d,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  out,err=p.communicate(json.dumps(req),timeout=60)
  data=(ctypes.c_size_t*10)()
  data[0]=ctypes.sizeof(data)
  ok=ctypes.windll.psapi.GetProcessMemoryInfo(ctypes.c_void_p(int(p._handle)),ctypes.byref(data),data[0])
  print(engine,encoder,round(time.perf_counter()-t,3),p.returncode,round(data[1]/1048576,1) if ok else None,out[-440:],err[-130:])
