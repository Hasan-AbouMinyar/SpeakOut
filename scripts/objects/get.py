import json, os, sys, time, urllib.request
UA={'User-Agent':'SpeakOutArt/1.0'}
def get(u):
    for t in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=90).read()
        except Exception as e: print('retry',u,e); time.sleep(5*(t+1))
    raise SystemExit('fail '+u)
PICK={'today':'alarm_clock_01','think':'lightbulb_01','listenTry':'portable_cassette_player','speak':'Megaphone_01',
 'takeAway':'binder_notebook','talk':'tea_set_01','listenRead':'book_encyclopedia_set_01','sounds':'boombox',
 'map':'seadogs_compass','review':'postcard_set_01','welcome':'vintage_suitcase','empty':'potted_plant_01',
 'rest':'wooden_lantern_01','offline':'classic_laptop','error':'magnifying_glass_01','finish':'brass_goblets'}
if not os.path.exists('models.json'): open('models.json','wb').write(get('https://api.polyhaven.com/assets?t=models'))
info=json.load(open('models.json'))
for scene,mid in PICK.items():
    d=f'm/{mid}'
    if os.path.exists(d+'/done'): continue
    os.makedirs(d,exist_ok=True)
    f=json.loads(get(f'https://api.polyhaven.com/files/{mid}'))
    if 'gltf' not in f: print('NO GLTF', scene, mid); continue
    g=f['gltf']['1k']['gltf']
    open(f"{d}/model.gltf",'wb').write(get(g['url']))
    for rel,inc in g.get('include',{}).items():
        p=os.path.join(d,rel); os.makedirs(os.path.dirname(p),exist_ok=True); open(p,'wb').write(get(inc['url']))
    open(d+'/done','w').write('1'); print(scene, mid, 'ok')
json.dump({k:{'id':v,'name':info[v]['name'],'authors':list(info[v].get('authors',{}).keys())} for k,v in PICK.items()},open('credits.json','w'),indent=1)
