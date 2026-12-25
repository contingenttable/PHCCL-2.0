import numpy as np,glob,os
D='deb/usr/share/makehuman/data/'
for f in glob.glob(D+'**/*.npz',recursive=True):
    if 'targets' in f or '3dobjs' in f: continue
    z=np.load(f,allow_pickle=True); o=f[:-4]+'.obj'
    if os.path.exists(o) or 'coord' not in z: continue
    fv=z['fvert'];fu=z['fuvs'] if 'fuvs' in z else None;vp=int(z['vertsPerPrimitive']) if 'vertsPerPrimitive' in z else 4
    with open(o,'w') as h:
        for v in z['coord']:h.write('v %.6f %.6f %.6f\n'%tuple(v))
        if fu is not None:
            for v in z['texco']:h.write('vt %.6f %.6f\n'%tuple(v[:2]))
        for i,q in enumerate(fv):
            q=list(q);u=list(fu[i]) if fu is not None else None
            if len(q)==4 and (q[3]==q[0]): q=q[:3];u=u and u[:3]
            h.write('f '+' '.join(f'{a+1}/{b+1}' for a,b in zip(q,u)) if u else 'f '+' '.join(str(a+1) for a in q));h.write('\n')
    print(o.split('data/')[1],len(z['coord']))
