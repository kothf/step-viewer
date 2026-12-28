# Reference for bench/simhole.bench.ts (offline; CalculiX and the gmsh module, writes h.* into the current folder):
#   python3 bench/simhole.py R L W T <size at the hole> <size away>      e.g. 5 100 40 10 0.5 4
# KIND=print: 20 % gyroid inside walls of 0.9 mm and 0.7 mm top and bottom (two materials); KIND=plastic: yield 250 MPa,
# tangent 2100 MPa; KIND=large: *STEP,NLGEOM; PULL = MPa at the ends (10; 100 for plastic)
# strip with a hole, one eighth, quadratic tets, fine at the hole; symmetric supports; 10 MPa pull
import gmsh, subprocess, math, sys, re, os
KIND=os.environ.get('KIND',''); PULL=float(os.environ.get('PULL',100 if KIND=='plastic' else 10)); CORE=float(os.environ.get('CORE',0))
R,L,W,T=[float(x) for x in sys.argv[1:5]]; hf=float(sys.argv[5]); hc=float(sys.argv[6])
gmsh.initialize(); gmsh.option.setNumber("General.Terminal",0)
o=gmsh.model.occ
b=o.addBox(0,0,0,L/2,W/2,T/2); c=o.addCylinder(0,0,-1,0,0,T+2,R); o.cut([(3,b)],[(3,c)])
if KIND=='print':
    b2=o.addBox(0,0,0,L/2-.9,W/2-.9,T/2-.7); c2=o.addCylinder(0,0,-1,0,0,T+2,R+.9); q,_=o.cut([(3,b2)],[(3,c2)])
    o.fragment([(3,b)],q)
o.synchronize()
def faces(ax,v):
    r=[]
    for d,t in gmsh.model.getEntities(2):
        bb=gmsh.model.getBoundingBox(d,t)
        if abs(bb[ax]-v)<1e-4 and abs(bb[ax+3]-v)<1e-4: r.append(t)
    return r
hole=[t for d,t in gmsh.model.getEntities(2) if gmsh.model.getType(2,t)=="Cylinder" and abs(gmsh.model.getBoundingBox(2,t)[4]-R)<.01]
f=gmsh.model.mesh.field
f.add("Distance",1); f.setNumbers(1,"SurfacesList",hole); f.setNumber(1,"Sampling",60)
f.add("Threshold",2); f.setNumber(2,"InField",1); f.setNumber(2,"SizeMin",hf); f.setNumber(2,"SizeMax",hc); f.setNumber(2,"DistMin",0.3*R); f.setNumber(2,"DistMax",3*R)
f.setAsBackgroundMesh(2)
for k in ("MeshSizeExtendFromBoundary","MeshSizeFromPoints","MeshSizeFromCurvature"): gmsh.option.setNumber("Mesh."+k,0)
gmsh.option.setNumber("Mesh.HighOrderOptimize",1)
gmsh.model.mesh.generate(3); gmsh.model.mesh.setOrder(2)
tags,co,_=gmsh.model.mesh.getNodes(); X={int(t):(co[3*i],co[3*i+1],co[3*i+2]) for i,t in enumerate(tags)}
et,en,nn=gmsh.model.mesh.getElements(3)
def ns(fs):
    s=set()
    for t in fs:
        n,_,_=gmsh.model.mesh.getNodes(2,t,includeBoundary=True); s.update(int(k) for k in n)
    return sorted(s)
top=faces(0,L/2)
with open("h.inp","w") as g:
    g.write("*NODE,NSET=NALL\n"); [g.write(f"{t},{p[0]:.10g},{p[1]:.10g},{p[2]:.10g}\n") for t,p in X.items()]
    g.write("*ELEMENT,TYPE=C3D10,ELSET=E\n")
    core=set()
    if KIND=='print':
        for d,t in gmsh.model.getEntities(3):
            if gmsh.model.getBoundingBox(d,t)[5]<T/2-.5: core.update(int(e) for e in gmsh.model.mesh.getElements(3,t)[1][0])
    n=[v for k in nn for v in k]; en=[[e for k in en for e in k]]; els={}
    for i,e in enumerate(en[0]):
        q=[int(v) for v in n[10*i:10*i+10]]; q[8],q[9]=q[9],q[8]; els[int(e)]=q; g.write(",".join(map(str,[int(e)]+q))+"\n")
    for a,nm in ((0,"SX"),(1,"SY"),(2,"SZ")): g.write(f"*NSET,NSET={nm}\n"+"\n".join(f"{k}," for k in ns(faces(a,0)))+"\n")
    if core: g.write("*ELSET,ELSET=CORE\n"+"\n".join(f"{e}," for e in core)+"\n*ELSET,ELSET=SKIN\n"+"\n".join(f"{e}," for e in els if e not in core)+"\n")
    g.write("*MATERIAL,NAME=S\n*ELASTIC\n210000,0.3\n"+("*PLASTIC\n250,0\n%g,1\n"%(250+2100/(1-2100/210000)) if KIND=='plastic' else ""))
    if core: g.write(f"*MATERIAL,NAME=C\n*ELASTIC\n{210000*CORE},0.3\n*SOLID SECTION,ELSET=CORE,MATERIAL=C\n*SOLID SECTION,ELSET=SKIN,MATERIAL=S\n")
    else: g.write("*SOLID SECTION,ELSET=E,MATERIAL=S\n")
    g.write("*STEP"+(",NLGEOM" if KIND=='large' else "")+"\n*STATIC"+("\n0.2,1" if KIND in('large','plastic') else "")+"\n*BOUNDARY\nSX,1,1\nSY,2,2\nSZ,3,3\n*DLOAD\n")
    tn=set(ns(top))
    F=[(0,1,2),(0,3,1),(1,3,2),(2,3,0)]
    for e,q in els.items():
        for k,fc in enumerate(F):
            if all(q[v] in tn for v in fc): g.write(f"{e},P{k+1},{-PULL}\n")
    g.write("*NODE FILE\nU\n*EL FILE\nS"+(",PEEQ" if KIND=="plastic" else "")+"\n*END STEP\n")
subprocess.run(["ccx","h"],stdout=subprocess.DEVNULL,env={"OMP_NUM_THREADS":"2","PATH":"/usr/bin:/bin"})
S={}; PE={}; on=False; pe=False
for l in open("h.frd"):
    if l.startswith(" -4  PE"): pe=True
    elif pe and l.startswith(" -3"): pe=False
    elif pe and l.startswith(" -1"): PE[int(l[3:13])]=float(l[13:25])
    elif l.startswith(" -4  STRESS"): on=True
    elif l.startswith(" -3"): on=False
    elif on and l.startswith(" -1"): S[int(l[3:13])]=[float(l[13+12*i:25+12*i]) for i in range(6)]
def vm(s): x,y,z,a,b,c=s; return math.sqrt(.5*((x-y)**2+(y-z)**2+(z-x)**2)+3*(a*a+b*b+c*c))
h=[k for k in ns(hole) if k in S]
best=max(h,key=lambda k:vm(S[k])); print("nodes",len(X),"peak on wall %.3f"%vm(S[best]),"at",[round(v,2) for v in X[best]])
if PE: print("plastic strain at the wall %.5g"%max(PE[k] for k in h if k in PE))
for a in range(60,91,3):
  for z,nm in ((0,"mid"),(T/2,"face")):
    k=min(h,key=lambda k:(X[k][0]-R*math.cos(math.radians(a)))**2+(X[k][1]-R*math.sin(math.radians(a)))**2+(X[k][2]-z)**2); print(a,nm,"%.2f"%vm(S[k]),end="  ")
print()
