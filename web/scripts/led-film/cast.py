from hum import *
import bmesh,numpy as np
from mathutils import Vector,Matrix
from rigk import *
def img(p,data=False):
    i=bpy.data.images.load(p,check_existing=True)
    if data:i.colorspace_settings.name='Non-Color'
    return i
AOV=['kit_a']
class Mat:
    def __init__(s,name,**k):
        s.m=bpy.data.materials.new(name);s.m.use_nodes=True;s.t=s.m.node_tree;s.b=s.t.nodes['Principled BSDF'];s.aov=None
        for a,v in k.items():s.set(a,v)
    def set(s,a,v):
        i=s.b.inputs[{'color':'Base Color','rough':'Roughness','metal':'Metallic','spec':'Specular IOR Level','sheen':'Sheen Weight','sheenr':'Sheen Roughness','coat':'Coat Weight','sss':'Subsurface Weight','em':'Emission Color','es':'Emission Strength','alpha':'Alpha','normal':'Normal'}[a]]
        if hasattr(v,'node'):s.t.links.new(v,i)
        else:i.default_value=(*v,1) if isinstance(v,tuple) and len(v)==3 else v
        return s
    def n(s,ty,**k):
        x=s.t.nodes.new(ty)
        for a,v in k.items():
            if a.startswith('i_'):
                q=x.inputs[int(a[2:])] if a[2:].isdigit() else x.inputs[a[2:]]
                if hasattr(v,'node'):s.t.links.new(v,q)
                else:q.default_value=v
            else:setattr(x,a,v)
        return x
    def tex(s,p,data=False):return s.n('ShaderNodeTexImage',image=img(p,data))
    def mask(s,v):
        a=s.n('ShaderNodeOutputAOV',aov_name=AOV[0]);s.t.links.new(v,a.inputs['Value']) if hasattr(v,'node') else setattr(a.inputs['Value'],'default_value',v);return s
    def bump(s,h,st=.3,d=.002,prev=None):
        b=s.n('ShaderNodeBump',i_Strength=st,i_Distance=d,i_Height=h);
        if prev:s.t.links.new(prev,b.inputs['Normal'])
        return b.outputs['Normal']
def cloth(k):
    M=Mat('kit_'+k,rough=.82,sheen=.25,spec=.25);M.set('color',M.tex(f'/tmp/b3d/kit_{k}_c.png').outputs[0]).mask(M.tex(f'/tmp/b3d/kit_{k}_m.png',True).outputs[0])
    tc=M.n('ShaderNodeTexCoord');wv=M.n('ShaderNodeTexNoise',i_Vector=tc.outputs['UV'],i_Scale=900.,i_Detail=0.)
    mp=M.n('ShaderNodeMapping',i_Vector=tc.outputs['Generated']);mp.inputs['Scale'].default_value=(5,5,2.1);mp.inputs['Rotation'].default_value=(.3,.5,.2)
    fo=M.n('ShaderNodeTexNoise',i_Vector=mp.outputs[0],i_Scale=2.3,i_Detail=3.,i_Distortion=1.6);rd=M.n('ShaderNodeValToRGB',i_0=fo.outputs[0]);rd.color_ramp.elements[0].position=.32;rd.color_ramp.elements[1].position=.62
    nm=M.n('ShaderNodeNormalMap',i_Color=M.tex(D+'clothes/male_casualsuit02/male_casualsuit02_normal.png',True).outputs[0],i_Strength=.9)
    M.set('normal',M.bump(wv.outputs[0],.12,.001,M.bump(rd.outputs[0],.10,.01,nm.outputs[0])));return M.m
def skin(k):
    M=Mat('skin_'+k,rough=.52,spec=.4,sss=.12);t=M.tex(f'/tmp/b3d/skin_{k}.png');M.set('color',t.outputs[0]);M.b.inputs['Subsurface Radius'].default_value=(.012,.005,.003);M.b.inputs['Subsurface Scale'].default_value=1.
    p=M.n('ShaderNodeTexNoise',i_Vector=M.n('ShaderNodeTexCoord').outputs['UV'],i_Scale=520.,i_Detail=3.);M.set('normal',M.bump(p.outputs[0],.22,.0012));M.mask(0.);return M.m
def obj(name,bm,mat,smooth=True,sub=0):
    me=bpy.data.meshes.new(name);bm.to_mesh(me);bm.free();o=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(o)
    for m in(mat if isinstance(mat,list) else [mat]):me.materials.append(m)
    if smooth:me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    if sub:x=o.modifiers.new('s','SUBSURF');x.levels=x.render_levels=sub
    return o
def cap(kitmask=1.,off=(0,0,0)):
    M=Mat('cap',rough=.85,sheen=.3,color=(.58,.58,.6)).mask(kitmask);tc=M.n('ShaderNodeTexCoord');gr=M.n('ShaderNodeSeparateXYZ',i_Vector=tc.outputs['Object']);an=M.n('ShaderNodeMath',operation='ARCTAN2',i_0=gr.outputs[0],i_1=M.n('ShaderNodeMath',operation='ADD',i_0=gr.outputs[1],i_1=.058-off[1]).outputs[0]);pn=M.n('ShaderNodeMath',operation='PINGPONG',i_0=an.outputs[0],i_1=math.pi/6);sm=M.n('ShaderNodeMapRange',i_0=pn.outputs[0],i_1=0.,i_2=.03);M.set('normal',M.bump(sm.outputs[0],.8,.0015,M.bump(M.n('ShaderNodeTexNoise',i_Vector=tc.outputs['Object'],i_Scale=900.).outputs[0],.2,.0006)));N=Mat('brim',rough=.8,color=(.008,.012,.03)).mask(0.)
    bm=bmesh.new();c=Vector((0,-.058,1.752))+Vector(off);n=40;rings=[]
    for j in range(9):
        a=j/8*math.pi/2;r=math.cos(a)**.62;z=.104*math.sin(a)-.006
        rings.append([bm.verts.new((c.x+.0945*r*math.sin(i/n*2*math.pi),c.y+.004*math.sin(a)-.1165*r*math.cos(i/n*2*math.pi),c.z+z+(.012*math.cos(i/n*2*math.pi)*(1-j/8)))) for i in range(n)] if j<8 else [bm.verts.new((c.x,c.y,c.z+z))])
    for j in range(7):
        for i in range(n):bm.faces.new((rings[j][i],rings[j][(i+1)%n],rings[j+1][(i+1)%n],rings[j+1][i]))
    for i in range(n):bm.faces.new((rings[7][i],rings[7][(i+1)%n],rings[8][0]))
    # brim, curved down at the sides
    g=[]
    for a in range(17):
        th=(a/16-.5)*2.15;row=[]
        for k in range(7):
            q=k/6;e=.076*math.cos(th*.72)**.6*q;x=(.0945+e*.32)*math.sin(th);y=-(.1165+e)*math.cos(th)-e*.1;row.append(bm.verts.new((c.x+x,c.y+y,c.z+.012*math.cos(th)-.019*q-.030*abs(math.sin(th))**2*q)))
        g.append(row)
    bf=[bm.faces.new((g[a][k],g[a+1][k],g[a+1][k+1],g[a][k+1])) for a in range(16) for k in range(6)]
    for f in bf:f.material_index=1
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    o=obj('cap',bm,[M.m,N.m]);x=o.modifiers.new('t','SOLIDIFY');x.thickness=.0035;x.offset=1;return o
def bat():
    W=Mat('willow',rough=.42,spec=.45,coat=.15);tc=W.n('ShaderNodeTexCoord');mp=W.n('ShaderNodeMapping',i_Vector=tc.outputs['Object']);mp.inputs['Scale'].default_value=(95,1,2.2)
    no=W.n('ShaderNodeTexNoise',i_Vector=mp.outputs[0],i_Scale=1.,i_Detail=4.,i_Distortion=.6);r=W.n('ShaderNodeValToRGB',i_0=no.outputs[0]);r.color_ramp.elements[0].color=(.50,.31,.15,1);r.color_ramp.elements[1].color=(.70,.50,.29,1);r.color_ramp.elements[0].position=.35;r.color_ramp.elements[1].position=.62;W.set('color',r.outputs[0]).mask(0.)
    G=Mat('grip',rough=.75,color=(.012,.014,.02)).mask(0.);wv=G.n('ShaderNodeTexWave',i_Vector=G.n('ShaderNodeTexCoord').outputs['Object'],i_Scale=26.,bands_direction='DIAGONAL');G.set('normal',G.bump(wv.outputs[0],.6,.002));S=Mat('sticker',rough=.3,color=(.008,.014,.04)).mask(0.);O=Mat('foil',rough=.28,metal=.9,color=(.75,.52,.22)).mask(0.)
    bm=bmesh.new();n=20;prev=None
    # z along the bat: 0 = middle of the grip, minus = towards the toe
    P=[(.155,0),(.155,1),(.12,1),(0,1),(-.10,1),(-.135,1.05),(-.17,2),(-.20,3),(-.24,4),(-.42,5),(-.62,5.4),(-.69,5),(-.712,3.6),(-.715,0)]
    for z,s in P:
        ring=[]
        for i in range(n):
            a=i/n*2*math.pi;x,y=math.sin(a),math.cos(a)
            if s<=1.05:R=.0165*min(s,1.05);p=(R*x,R*y)
            else:
                w={2:.034,3:.050,4:.054,5:.054,5.4:.054,3.6:.047}[s];q=lambda v:math.copysign(abs(v)**.35,v);back={2:.020,3:.022,4:.026,5:.034,5.4:.036,3.6:.016}[s]
                X=w*q(x);p=(X,.016*q(y) if y>0 else -(.010+back*max(0,1-abs(X)/w)**.8)*abs(y)**.35)
            ring.append(bm.verts.new((*p,z)))
        if prev:
            for i in range(n):f=bm.faces.new((prev[i],prev[(i+1)%n],ring[(i+1)%n],ring[i]));f.material_index=1 if z>=-.135 else 0
        prev=ring
    bm.faces.new(prev);o=obj('bat',bm,[W.m,G.m]);b=o.modifiers.new('e','EDGE_SPLIT');b.split_angle=.9
    for z0,z1,m in((-.24,-.36,S.m),(-.365,-.372,O.m),(-.228,-.235,O.m)):
        bm=bmesh.new();v=[bm.verts.new(p) for p in((-.046,.0166,z0),(.046,.0166,z0),(.046,.0166,z1),(-.046,.0166,z1))];bm.faces.new(v);q=obj('st',bm,m,False);q.parent=o
    return o
def ball():
    M=Mat('felt',rough=.95,sheen=.8);tc=M.n('ShaderNodeTexCoord');no=M.n('ShaderNodeTexNoise',i_Vector=tc.outputs['Object'],i_Scale=420.,i_Detail=3.)
    r=M.n('ShaderNodeValToRGB',i_0=no.outputs[0]);r.color_ramp.elements[0].color=(.20,.36,.010,1);r.color_ramp.elements[1].color=(.52,.78,.045,1);r.color_ramp.elements[0].position=.3;r.color_ramp.elements[1].position=.7;M.set('color',r.outputs[0]).mask(0.);M.set('normal',M.bump(no.outputs[0],1.,.002));M.set('em',(.35,.6,.03));M.set('es',.06)
    bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=5,radius=.0335);o=obj('ball',bm,M.m)
    L=Mat('seam',rough=.7,color=(.8,.82,.74)).mask(0.);c=bpy.data.curves.new('seam','CURVE');c.dimensions='3D';c.bevel_depth=.0011;s=c.splines.new('POLY');s.use_cyclic_u=True;s.points.add(159);a=.75;b=.25
    for i in range(160):
        t=i/160*2*math.pi;p=Vector((a*math.cos(t)+b*math.cos(3*t),a*math.sin(t)-b*math.sin(3*t),2*math.sqrt(a*b)*math.sin(2*t))).normalized()*.0335;s.points[i].co=(*p,1)
    q=bpy.data.objects.new('seam',c);c.materials.append(L.m);bpy.context.scene.collection.objects.link(q);q.parent=o;o.rotation_mode='QUATERNION';return o
def actor(k,macro=None,hair='short04',withbat=False,capped=True):
    AOV[0]='kit_'+k
    o=human(macro,hair=hair,sub=1);o['suit'].data.materials[0]=cloth(k)
    me=o['suit'].data;uv=me.uv_layers.active.data;done=set()          # the waistband sits well under the shirt
    for p in me.polygons:
        for li in p.loop_indices:
            u,v=uv[li].uv;vi=me.loops[li].vertex_index;y=(1-v)*2048
            if u*2048<1475 and 846<y<1120 and vi not in done:done.add(vi);q=me.vertices[vi];q.co=q.co-q.normal*.020*min(1,(1120-y)/110)
    b=o['body'];b.data.materials.clear();b.data.materials.append(skin(k));x=b.modifiers.new('sub','SUBSURF');x.levels=x.render_levels=1;b.data.polygons.foreach_set('use_smooth',[True]*len(b.data.polygons))
    S=Mat('shoe',rough=.55);S.set('color',S.tex('/tmp/b3d/shoe.png').outputs[0]).mask(0.);o['shoes'].data.materials[0]=S.m
    if capped:
        off=o['rig'].data.bones['head'].head_local-Vector((0,-.048,1.697));c=cap(off=off);c.parent=o['rig'];c.parent_type='BONE';c.parent_bone='head';h=o['rig'].data.bones['head'];c.matrix_parent_inverse=(h.matrix_local@Matrix.Translation((0,h.length,0))).inverted();o['cap']=c
        g=o['hair'];me=g.data;bm=bmesh.new();bm.from_mesh(me)               # under the cap the hair only shows at the sides and the neck
        for v in bm.verts:
            c0=Vector((0,-.058,1.752))+off;d=v.co-c0
            if d.z>-.004:
                r=math.sqrt((d.x/.097)**2+(d.y/.119)**2+(max(d.z,0)/.110)**2)
                if r>.90:v.co=c0+d*(.90/r)
        bm.to_mesh(me);bm.free()
        if me.shape_keys:pass
    if withbat:o['bat']=bat();o['bat'].rotation_mode='QUATERNION'
    o['B']=Body(o['rig']);return o

def drape(o,f0,f1,loose=-.05,sub=1):      # the shirt as real cloth over the moving body; trousers, collar and cuffs stay where the body takes them
    su=o['suit'];me=su.data;uv=me.uv_layers.active.data;V=len(me.vertices);w=np.zeros(V);c=np.zeros(V)
    for p in me.polygons:
        for li in p.loop_indices:
            u,v=uv[li].uv;x,y=u*2048,(1-v)*2048;vi=me.loops[li].vertex_index;s=0.
            if y>846 and x<1475:s=1.                                                  # trousers
            elif x<1475:                                                              # body: held at the neck and the shoulders
                s=np.clip((250-y)/110,0,1)
            else:s=1.
            w[vi]+=s;c[vi]+=1
    w/=np.maximum(c,1);g=su.vertex_groups.new(name='pin')
    for i,x in enumerate(w):
        if x>0:g.add([i],float(x),'REPLACE')
    for m in list(su.modifiers):
        if m.type=='SUBSURF':su.modifiers.remove(m)
    a=su.modifiers.new('s1','SUBSURF');a.levels=a.render_levels=sub
    m=su.modifiers.new('cloth','CLOTH');k=m.settings;k.vertex_group_mass='pin';k.quality=5;k.mass=.16;k.tension_stiffness=k.compression_stiffness=14;k.shear_stiffness=6;k.bending_stiffness=.05;k.tension_damping=k.compression_damping=4;k.air_damping=1.2;k.shrink_min=loose;k.pin_stiffness=1
    m.collision_settings.collision_quality=2;m.collision_settings.distance_min=.006;m.collision_settings.use_self_collision=False;m.point_cache.frame_start=f0;m.point_cache.frame_end=f1
    b=o['body']
    d=b.copy();d.data=b.data.copy();bpy.context.scene.collection.objects.link(d);d.hide_render=True;d.name='collide'
    for x in list(d.modifiers):
        if x.type=='SUBSURF':d.modifiers.remove(x);continue
        if x.type=='MASK' and 'elper' not in x.name+x.vertex_group:d.modifiers.remove(x)
    cm=d.modifiers.new('c','COLLISION');d.collision.thickness_outer=.006;d.collision.damping=.4
    return m
