# the ground at night. Metres; striker's stumps at y=0, bowler's at y=20.12, the bowler runs to -y
from cast import *
import random
LAMPS=[];BANK=[]
def em(name,c,s):
    M=Mat(name,rough=1.,color=(0,0,0));M.set('em',c);M.set('es',s);return M
def box(bm,c,s):
    r=bmesh.ops.create_cube(bm,size=1.);
    for v in r['verts']:v.co=Vector((v.co.x*s[0]+c[0],v.co.y*s[1]+c[1],v.co.z*s[2]+c[2]))
def stumps(y,name='st'):
    W=Mat('stump',rough=.4,coat=.2,color=(.72,.50,.24)).mask(0.);N=Mat('stband',rough=.4,color=(.01,.016,.045)).mask(0.);o=[]
    for i in(-1,0,1):
        bm=bmesh.new();n=16;pr=None
        for z,r in((0,.018),(.69,.018),(.703,.016),(.711,.010),(.711,.0)):
            ring=[bm.verts.new((r*math.sin(a/n*2*math.pi),r*math.cos(a/n*2*math.pi),z)) for a in range(n)] if r else [bm.verts.new((0,0,z))]
            if pr:
                for a in range(n):bm.faces.new((pr[a],pr[(a+1)%n],ring[(a+1)%n],ring[a]) if r else (pr[a],pr[(a+1)%n],ring[0]))
            pr=ring
        s=obj(f'{name}{i}',bm,W.m);s.location=(i*.0935,y,0)
        bm=bmesh.new();bmesh.ops.create_cone(bm,segments=20,radius1=.0186,radius2=.0186,depth=.20);q=obj('b',bm,N.m);q.location=(0,0,.50);q.parent=s;s.rotation_mode='QUATERNION';o.append(s)
    b=[]
    for i in(-1,1):
        bm=bmesh.new();bmesh.ops.create_cone(bm,segments=12,radius1=.0075,radius2=.0075,depth=.092,cap_ends=True);q=obj('bail',bm,W.m);q.rotation_mode='QUATERNION';q.rotation_quaternion=Quaternion((0,1,0),math.pi/2);q.location=(i*.047,y,.7175);b.append(q)
    return o,b
SUN=dict(el=34,az=205)
def world(grass=((0,1),),blades=26000,seed=3,sun=None):
    s=bpy.context.scene;w=bpy.data.worlds.new('day');s.world=w;w.use_nodes=True;nt=w.node_tree;bg=nt.nodes['Background'];el,az=(sun or (SUN['el'],SUN['az']))
    co=nt.nodes.new('ShaderNodeTexCoord');sx=nt.nodes.new('ShaderNodeSeparateXYZ');nt.links.new(co.outputs['Generated'],sx.inputs[0]);rp=nt.nodes.new('ShaderNodeValToRGB');e=rp.color_ramp.elements;e[0].position=0.;e[0].color=(.62,.70,.76,1);e[1].position=.75;e[1].color=(.09,.21,.52,1);m=e.new(.10);m.color=(.50,.64,.80,1);m=e.new(.32);m.color=(.21,.39,.70,1);nt.links.new(sx.outputs[2],rp.inputs[0])
    mp=nt.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(1.6,1.6,6.5);nt.links.new(co.outputs['Generated'],mp.inputs[0]);no=nt.nodes.new('ShaderNodeTexNoise');no.inputs['Scale'].default_value=1.5;no.inputs['Detail'].default_value=9;no.inputs['Roughness'].default_value=.6;no.inputs['Distortion'].default_value=.4;nt.links.new(mp.outputs[0],no.inputs['Vector']);cr=nt.nodes.new('ShaderNodeValToRGB');cr.color_ramp.elements[0].position=.52;cr.color_ramp.elements[1].position=.76;nt.links.new(no.outputs[0],cr.inputs[0])
    mx=nt.nodes.new('ShaderNodeMixRGB');mx.inputs[2].default_value=(.93,.93,.92,1);nt.links.new(cr.outputs[0],mx.inputs[0]);nt.links.new(rp.outputs[0],mx.inputs[1]);nt.links.new(mx.outputs[0],bg.inputs[0]);bg.inputs[1].default_value=.95
    l=bpy.data.lights.new('sun','SUN');l.energy=5.2;l.angle=.012;l.color=(1.,.93,.82);o=bpy.data.objects.new('sun',l);d=Vector((math.sin(az*D2R)*math.cos(el*D2R),math.cos(az*D2R)*math.cos(el*D2R),math.sin(el*D2R)));o.rotation_euler=d.to_track_quat('Z','Y').to_euler();s.collection.objects.link(o)
    # turf with mown bands
    G=Mat('turf',rough=.95,spec=.1).mask(0.);tc=G.n('ShaderNodeTexCoord');sp=G.n('ShaderNodeSeparateXYZ',i_Vector=tc.outputs['Object']);pp=G.n('ShaderNodeMath',operation='PINGPONG',i_0=sp.outputs[1],i_1=5.);st=G.n('ShaderNodeMapRange',i_0=pp.outputs[0],i_1=2.4,i_2=2.6)
    nz=G.n('ShaderNodeTexNoise',i_Vector=tc.outputs['Object'],i_Scale=55.,i_Detail=6.);mx=G.n('ShaderNodeMixRGB',i_0=st.outputs[0],i_1=(.055,.125,.026,1),i_2=(.085,.180,.038,1));m2=G.n('ShaderNodeMixRGB',blend_type='MULTIPLY',i_0=.75,i_1=mx.outputs[0],i_2=nz.outputs[0]);G.set('color',m2.outputs[0]);G.set('normal',G.bump(nz.outputs[0],1.,.03))
    bpy.ops.mesh.primitive_circle_add(vertices=90,radius=90,fill_type='NGON',location=(0,10,0));bpy.context.object.data.materials.append(G.m)
    P=Mat('pitch',rough=.93,spec=.12).mask(0.);tc=P.n('ShaderNodeTexCoord');a=P.n('ShaderNodeTexNoise',i_Vector=tc.outputs['Object'],i_Scale=3.,i_Detail=9.,i_Roughness=.7);r=P.n('ShaderNodeValToRGB',i_0=a.outputs[0]);r.color_ramp.elements[0].color=(.17,.115,.066,1);r.color_ramp.elements[1].color=(.34,.255,.16,1);r.color_ramp.elements[0].position=.32;r.color_ramp.elements[1].position=.68
    cr=P.n('ShaderNodeTexVoronoi',feature='DISTANCE_TO_EDGE',i_Vector=tc.outputs['Object'],i_Scale=7.);cm=P.n('ShaderNodeMapRange',i_0=cr.outputs[0],i_1=0.,i_2=.018,i_3=.55,i_4=1.);mm=P.n('ShaderNodeMixRGB',blend_type='MULTIPLY',i_0=1.,i_1=r.outputs[0],i_2=cm.outputs[0]);P.set('color',mm.outputs[0]);P.set('normal',P.bump(a.outputs[0],.7,.02))
    bm=bmesh.new();v=[bm.verts.new(p) for p in((-1.52,-1.6,.004),(1.52,-1.6,.004),(1.52,21.7,.004),(-1.52,21.7,.004))];bm.faces.new(v);obj('pitch',bm,P.m,False)
    L=Mat('chalk',rough=.95,color=(.78,.78,.75)).mask(0.);bm=bmesh.new()
    for y,d in((0,1),(20.12,-1)):
        box(bm,(0,y,.006),(2.64,.05,.004));box(bm,(0,y+d*1.22,.006),(3.66,.05,.004))
        for x in(-1.32,1.32):box(bm,(x,y+d*0.0,.006),(.05,2.44,.004))
    obj('lines',bm,L.m,False)
    # round the ground: trees, a low pavilion, canopies with people under them
    rnd=np.random.default_rng(11);LM=[]
    for i,c in enumerate(((.030,.075,.018),(.045,.095,.022),(.022,.058,.020))):
        T=Mat(f'leaf{i}',rough=.8,spec=.15).mask(0.);tc=T.n('ShaderNodeTexCoord');n1=T.n('ShaderNodeTexNoise',i_Vector=tc.outputs['Object'],i_Scale=2.6,i_Detail=6.);r=T.n('ShaderNodeValToRGB',i_0=n1.outputs[0]);r.color_ramp.elements[0].color=(*[x*.35 for x in c],1);r.color_ramp.elements[1].color=(*[x*2.1 for x in c],1);r.color_ramp.elements[0].position=.36;r.color_ramp.elements[1].position=.66;T.set('color',r.outputs[0]);LM.append(T.m)
    tr=[];rr=random.Random(4)
    for k in range(3):
        bm=bmesh.new()
        for j in range(26):
            u=rnd.normal(0,1,3);u/=np.linalg.norm(u);R=rnd.uniform(1.3,2.4);q=bmesh.ops.create_icosphere(bm,subdivisions=5,radius=R);cc=Vector((u[0]*3.4,u[1]*3.4,7.2+u[2]*2.7))
            for v in q['verts']:
                x,y,z=v.co;h=math.sin(x*4.3+j)*math.sin(y*3.9)*math.sin(z*4.7+j)*.22+math.sin(x*17+j)*math.sin(y*19+x*3)*math.sin(z*16+j)*.13+rr.uniform(-.055,.055);v.co=v.co*(1+h)+cc
        o=obj(f'tree{k}',bm,LM[k]);o.location=(0,0,-60);tr.append(o.data)
    for i in range(64):
        a=i/64*2*math.pi+rnd.uniform(-.04,.04);R=rnd.uniform(86,104);o=bpy.data.objects.new('t',tr[i%3]);o.location=(R*math.sin(a),10+R*math.cos(a),rnd.uniform(-2.6,-.6));k=rnd.uniform(.85,1.5);o.scale=(k*1.15,k*1.15,k);o.rotation_euler=(0,0,rnd.uniform(0,6));s.collection.objects.link(o)
    bm=bmesh.new();n=140;V=[[bm.verts.new((r*math.sin(i/n*2*math.pi),10+r*math.cos(i/n*2*math.pi),z*(1+.12*math.sin(i*2.7)+.1*math.sin(i*7.1)))) for i in range(n)] for r,z in((82,0),(83.,3.6),(86,5.2))]
    for j in(0,1):
        for i in range(n):bm.faces.new((V[j][i],V[j][(i+1)%n],V[j+1][(i+1)%n],V[j+1][i]))
    obj('hedge',bm,LM[2])
    WL=Mat('wall',rough=.9,color=(.62,.57,.48)).mask(0.);DK=Mat('shade',rough=1.,color=(.05,.05,.055)).mask(0.);CN=[Mat('canw',rough=.8,color=(.78,.77,.73)).mask(0.),Mat('cann',rough=.8,color=(.025,.045,.13)).mask(0.),Mat('cang',rough=.8,color=(.62,.40,.13)).mask(0.)]
    CP=[Mat(f'p{i}',rough=.9,color=c).mask(0.) for i,c in enumerate(((.62,.62,.6),(.42,.07,.05),(.05,.12,.36),(.62,.42,.10),(.07,.07,.08),(.10,.28,.16)))]
    for i in range(30):
        a=(i+.5)/30*2*math.pi;ca,sa=math.cos(a),math.sin(a);M=Matrix(((ca,sa,0,74*sa),(-sa,ca,0,10+74*ca),(0,0,1,0),(0,0,0,1)))
        if i in(0,1,29,14,15,16):                      # the pavilion behind each end
            for b,m in((((0,6,3.4),(15.2,6,6.8)),WL),(((0,2.7,1.9),(14,.6,2.2)),DK),(((0,2.7,5.1),(14,.6,1.9)),DK),(((0,1.4,7.1),(16,9,.35)),CN[1])):
                bm=bmesh.new();box(bm,*b);o=obj('pav',bm,m.m,False);o.matrix_world=M
        elif i%3:
            bm=bmesh.new();V=[bm.verts.new(p) for p in((-6.6,-2.2,2.7),(6.6,-2.2,2.7),(6.6,2.4,2.7),(-6.6,2.4,2.7),(-3.3,0,4.1),(3.3,0,4.1))]
            for f in((0,1,5,4),(1,2,5),(2,3,4,5),(3,0,4)):bm.faces.new([V[q] for q in f])
            o=obj('can',bm,CN[i%3 if i%2 else 0].m,False);o.matrix_world=M;bm=bmesh.new()
            for x in(-6.5,-2.2,2.2,6.5):box(bm,(x,-2.1,1.35),(.08,.08,2.7))
            o=obj('poles',bm,CN[0].m,False);o.matrix_world=M
    for k in range(6):                                 # people, always out of focus
        bm=bmesh.new()
        for j in range(170):
            a=rnd.uniform(0,2*math.pi);R=rnd.uniform(71.5,76);h=rnd.uniform(1.5,1.8);p=Vector((R*math.sin(a),10+R*math.cos(a),0));q=bmesh.ops.create_icosphere(bm,subdivisions=1,radius=.5)
            for v in q['verts']:v.co=Vector((v.co.x*.52,v.co.y*.42,v.co.z*.8))+p+Vector((0,0,h-.72))
        obj('folk',bm,CP[k].m)
    HM=Mat('heads',rough=.8,color=(.12,.065,.04)).mask(0.);rnd2=np.random.default_rng(11)
    E=Mat('board',rough=1.,color=(0,0,0)).mask(0.);tx=E.tex('/tmp/b3d/board.png');E.set('em',tx.outputs[0]);E.set('es',.62);bm=bmesh.new();ul=bm.loops.layers.uv.new('uv')
    for i in range(96):
        a0,a1=i/96*2*math.pi,(i+1)/96*2*math.pi;v=[bm.verts.new((67*math.sin(a),10+67*math.cos(a),z)) for a,z in((a0,.12),(a1,.12),(a1,1.02),(a0,1.02))];f=bm.faces.new(v)
        for l,(p,q) in zip(f.loops,((0,0),(1,0),(1,1),(0,1))):l[ul].uv=((i%4+p)/4,q)
    obj('boards',bm,E.m,False)
    if blades:
        rnd=np.random.default_rng(seed);B=Mat('blade',rough=.6,spec=.3,color=(.085,.21,.035)).mask(0.);B.b.inputs['Transmission Weight'].default_value=0
        for(cx,cy) in grass:
            N=blades;x=cx+rnd.uniform(-2.6,2.6,N);y=cy+rnd.uniform(-2.6,2.6,N);k=(abs(x)>1.5+rnd.normal(0,.05,N))|(y>21.7)|(y<-1.6);x,y=x[k],y[k];N=len(x);h=rnd.uniform(.018,.042,N);a=rnd.uniform(0,6.283,N);w=.0016;lx,ly=rnd.normal(0,.35,N)*h,rnd.normal(0,.35,N)*h
            co=np.empty((N*3,3));co[0::3]=np.stack([x-w*np.cos(a),y-w*np.sin(a),0*x],1);co[1::3]=np.stack([x+w*np.cos(a),y+w*np.sin(a),0*x],1);co[2::3]=np.stack([x+lx,y+ly,h],1)
            me=bpy.data.meshes.new('gr');me.vertices.add(N*3);me.vertices.foreach_set('co',co.ravel());me.loops.add(N*3);me.loops.foreach_set('vertex_index',np.arange(N*3));me.polygons.add(N);me.polygons.foreach_set('loop_start',np.arange(N)*3);me.update();me.validate();o=bpy.data.objects.new('gr',me);me.materials.append(B.m);s.collection.objects.link(o)
def lamps(*a):pass
def setup(w=1280,h=720,spp=40,fps=30,blur=.5):
    s=bpy.context.scene;s.render.engine='CYCLES';c=s.cycles;c.samples=spp;c.use_adaptive_sampling=True;c.adaptive_threshold=.06;c.use_denoising=True;c.denoiser='OPENIMAGEDENOISE';c.denoising_quality='FAST';c.denoising_prefilter='FAST';c.max_bounces=3;c.diffuse_bounces=1;c.glossy_bounces=2;c.transparent_max_bounces=6;c.sample_clamp_indirect=4;c.caustics_reflective=c.caustics_refractive=False
    s.render.resolution_x=w;s.render.resolution_y=h;s.render.fps=fps;s.render.use_motion_blur=blur>0;s.render.motion_blur_shutter=blur or .5;s.render.use_persistent_data=True;s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast' if 'AgX - Medium High Contrast' in [x.name for x in type(s.view_settings).bl_rna.properties['look'].enum_items] else 'None'
    for k in('kit_a','kit_b'):a=s.view_layers[0].aovs.add();a.name=k;a.type='VALUE'
    cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam'));s.collection.objects.link(cam);s.camera=cam;cam.rotation_mode='QUATERNION';cam.data.dof.use_dof=True;cam.data.sensor_width=36
    i=s.render.image_settings;i.file_format='OPEN_EXR_MULTILAYER';i.color_depth='16';i.exr_codec='DWAA' if 'DWAA' in [x.identifier for x in i.bl_rna.properties['exr_codec'].enum_items] else 'ZIP';return cam
def shoot(cam,f,p,t,lens=50,focus=None,fstop=2.8,roll=0.):
    p=Vector([float(x) for x in p]);t=Vector([float(x) for x in t]);cam.location=p;cam.rotation_quaternion=(t-p).to_track_quat('-Z','Y')@Quaternion((0,0,1),roll);cam.data.lens=lens;cam.data.dof.focus_distance=(Vector([float(x) for x in focus])-p).length if focus is not None else (t-p).length;cam.data.dof.aperture_fstop=fstop
    for a in('location','rotation_quaternion'):cam.keyframe_insert(a,frame=f)
    cam.data.keyframe_insert('lens',frame=f);cam.data.dof.keyframe_insert('focus_distance',frame=f)
def lin():                    # all keys are one per frame: straight between them
    pass
