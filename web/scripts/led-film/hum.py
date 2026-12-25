import sys,bpy,os,math
sys.path.insert(0,'/tmp/b3d/site')
D='/tmp/b3d/deb/usr/share/makehuman/data/'
bpy.ops.wm.read_factory_settings(use_empty=True)
os.makedirs('/tmp/b3d/ext',exist_ok=True)
bpy.utils.extension_path_user=lambda p,path='',create=False:'/tmp/b3d/ext'
import mpfb
_P={"mpfb_shelf_label":"MPFB"}
mpfb.get_preference=lambda n:_P.get(n)
mpfb.register()
from mpfb.services.humanservice import HumanService as H
from mpfb.services.targetservice import TargetService as TS
MACRO=dict(gender=1.0,age=.5,muscle=.68,weight=.42,proportions=.75,height=.6,cupsize=.5,firmness=.5,race=dict(asian=.25,caucasian=.55,african=.2))
def human(macro=None,skin='young_caucasian_male2',hair='short04',suit='male_casualsuit02',shoes='shoes05',sub=1):
    m=dict(MACRO,**(macro or {}))
    b=H.create_human(macro_detail_dict=m)
    sk=[f for f in os.listdir(D+'skins/'+skin) if f.endswith('.mhmat')] if os.path.isdir(D+'skins/'+skin) else []
    if sk:H.set_character_skin(D+'skins/'+skin+'/'+sk[0],b,skin_type='MAKESKIN')
    rig=H.add_builtin_rig(b,'game_engine')
    o={'body':b,'rig':rig}
    for k,p,t in[('eyes','eyes/high-poly/high-poly','Eyes'),('brow','eyebrows/eyebrow001/eyebrow001','Eyebrows'),('hair',f'hair/{hair}/{hair}','Hair'),('suit',f'clothes/{suit}/{suit}','Clothes'),('shoes',f'clothes/{shoes}/{shoes}','Clothes')]:
        o[k]=H.add_mhclo_asset(D+p+'.mhclo',b,asset_type=t,material_type='MAKESKIN',subdiv_levels=sub)
    return o
