#!/usr/bin/env python3
"""Fit and bind removable wardrobe meshes to the shared Classic Gopher rig.

Offline assembly only. The base geometry is never regenerated; a costume is
added as one skinned mesh and soft clothes follow the base body correctives.
"""
from __future__ import annotations
import argparse, copy, hashlib, json, re, struct
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

CATS={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}
SIZE={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}

class GLB:
    def __init__(self,path):
        with open(path,'rb') as f:
            magic,ver,n=struct.unpack('<4sII',f.read(12))
            if (magic,ver)!=(b'glTF',2):raise ValueError(f'Not a GLB 2: {path}')
            size,typ=struct.unpack('<I4s',f.read(8))
            assert typ==b'JSON'
            self.doc=json.loads(f.read(size))
            header=f.read(8)
            self.buf=bytearray()
            if header:
                size,typ=struct.unpack('<I4s',header);assert typ==b'BIN\0'
                self.buf=bytearray(f.read(size))
    def _view(self, v, d, count, width, off=0):
        meta=self.doc['bufferViews'][v]
        return np.ndarray((count,width),d,self.buf,meta.get('byteOffset',0)+off,
                          (meta.get('byteStride',d.itemsize*width),d.itemsize))
    def get(self,i):
        a=self.doc['accessors'][i];d=np.dtype(CATS[a['componentType']]);w=SIZE[a['type']];c=a['count']
        p=self._view(a['bufferView'],d,c,w,a.get('byteOffset',0)).copy() if 'bufferView' in a else np.zeros((c,w),d)
        if 'sparse' in a:
            s=a['sparse'];ind=s['indices'];v=s['values'];n=s['count']
            ix=self._view(ind['bufferView'],np.dtype(CATS[ind['componentType']]),n,1,ind.get('byteOffset',0)).ravel()
            p[ix]=self._view(v['bufferView'],d,n,w,v.get('byteOffset',0))
        if a.get('normalized'):
            lim=np.iinfo(d)
            p=np.maximum(p.astype(float)/lim.max,-1) if lim.min<0 else p.astype(float)/lim.max
        return p
    def view(self,arr,target=None):
        b=arr if isinstance(arr,(bytes,bytearray)) else np.ascontiguousarray(arr).tobytes()
        self.buf.extend(b'\0'*(-len(self.buf)%4))
        d={'buffer':0,'byteOffset':len(self.buf),'byteLength':len(b)}
        if target:d['target']=target
        self.buf.extend(b);vs=self.doc.setdefault('bufferViews',[]);vs.append(d)
        return len(vs)-1
    def put(self,arr,ct=5126,kind='VEC3',target=None,bounds=False,sparse=False):
        arr=np.ascontiguousarray(arr,dtype=CATS[ct]); arr=arr.reshape(-1,SIZE[kind])
        a={'componentType':ct,'count':len(arr),'type':kind}
        if bounds:a.update(min=arr.min(0).tolist(),max=arr.max(0).tolist())
        nz=np.flatnonzero(abs(arr).max(1)>.00022) if sparse else None
        if sparse and 0<len(nz)<len(arr)*.82:
            ik=5123 if len(arr)<=65535 else 5125
            a['sparse']={'count':len(nz),'indices':{'bufferView':self.view(nz.astype(CATS[ik])),'componentType':ik},
                         'values':{'bufferView':self.view(arr[nz])}}
        elif sparse and not len(nz):
            # A sparse accessor with one explicit zero is legal and avoids an
            # enormous fully-zero buffer for the costumes' unused morphs.
            a['sparse']={'count':1,'indices':{'bufferView':self.view(np.zeros(1,'<u2')),'componentType':5123},
                         'values':{'bufferView':self.view(np.zeros((1,SIZE[kind]),dtype=arr.dtype))}}
        else:a['bufferView']=self.view(arr,target)
        aa=self.doc.setdefault('accessors',[]);aa.append(a)
        return len(aa)-1
    def save(self,path):
        self.buf.extend(b'\0'*(-len(self.buf)%4));self.doc['buffers']=[{'byteLength':len(self.buf)}]
        js=json.dumps(self.doc,separators=(',',':'),ensure_ascii=False).encode()
        js+=b' '*(-len(js)%4)
        with open(path,'wb') as f:
            f.write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(self.buf)))
            f.write(struct.pack('<I4s',len(js),b'JSON'));f.write(js)
            f.write(struct.pack('<I4s',len(self.buf),b'BIN\0'));f.write(self.buf)

def unit(p):return p/np.maximum(1e-12,np.linalg.norm(p,axis=-1,keepdims=True))
def pose(n):
    if 'matrix' in n:return np.array(n['matrix']).reshape(4,4).T
    T=np.eye(4);T[:3,:3]=Rotation.from_quat(n.get('rotation',[0,0,0,1])).as_matrix()*n.get('scale',[1,1,1])
    T[:3,3]=n.get('translation',[0,0,0]);return T
def walk(source):
    docs=source.doc
    def rec(i,M,extras):
        n=docs['nodes'][i];M=M@pose(n);tags={**extras,**n.get('extras',{})}
        if 'mesh' in n:yield n,M,tags,docs['meshes'][n['mesh']]
        for j in n.get('children',[]):yield from rec(j,M,tags)
    for i in docs['scenes'][docs.get('scene',0)]['nodes']:yield from rec(i,np.eye(4),{})
def copy_materials(dest,source):
    S=source.doc;D=dest.doc
    for name in ('materials','textures','images','samplers'):D.setdefault(name,[])
    offs={k:len(D[k]) for k in ('materials','textures','images','samplers')}
    for x in S.get('images',[]):
        c=copy.deepcopy(x)
        if 'bufferView' in c:
            v=S['bufferViews'][c['bufferView']]
            st=v.get('byteOffset',0);c['bufferView']=dest.view(source.buf[st:st+v['byteLength']])
        D['images'].append(c)
    D['samplers']+=copy.deepcopy(S.get('samplers',[]))
    for x in S.get('textures',[]):
        x=copy.deepcopy(x)
        if 'sampler' in x:x['sampler']+=offs['samplers']
        if 'source' in x:x['source']+=offs['images']
        for e in x.get('extensions',{}).values():
            if 'source' in e:e['source']+=offs['images']
        D['textures'].append(x)
    def remap(o):
        if isinstance(o,dict):
            for k,v in o.items():
                if (k.endswith('Texture') or k.endswith('TextureInfo')) and isinstance(v,dict) and 'index' in v:
                    v['index']+=offs['textures']
                remap(v)
        elif isinstance(o,list):
            for v in o:remap(v)
    for x in S.get('materials',[]):
        m=copy.deepcopy(x);remap(m);D['materials'].append(m)
    for k in ('extensionsUsed','extensionsRequired'):
        if S.get(k):D[k]=sorted(set(D.get(k,[])+S[k]))
    return offs['materials']

def auto_fit(p, normal, tree, surface, body_weights):
    distance,j=tree.query(p,k=6,workers=2)
    # A sleeve follows the surface nearby. Prefer neighbours whose normal
    # agrees with the exterior of a panel when a seam passes very close.
    rot=np.clip((surface[j]*normal[:,None]).sum(2),-.5,1)
    w=np.exp(-((distance-distance[:,:1])/.043)**2)*(0.62+.38*rot)
    w/=w.sum(1)[:,None]
    W=np.einsum('ij,ijk->ik',w,body_weights[j])
    return j,w,W

def normals(p,f):
    v=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]);a=np.zeros_like(p)
    for k in range(3):np.add.at(a,f[:,k],v)
    return unit(a)

def coat_geometry(g):
    p=g.doc['meshes'][11]['primitives'][0];v=g.get(p['attributes']['POSITION']);f=g.get(p['indices']).reshape(-1,3)
    use=np.unique(f);ii=np.full(len(v),-1,dtype='i');ii[use]=np.arange(len(use));r=ii[f]
    m=coo_matrix((np.ones(r.size,'i1'),(r.ravel(),r[:,[1,2,0]].ravel())),shape=(len(use),len(use))).tocsr()
    _,ct=connected_components(m,directed=False)
    return p,v,f,use,ct,ii

def mask_fur(g, patches, P, N, head_radius=.22):
    if not patches:return 0
    prim,V,F,used,ct,ii=coat_geometry(g)
    samples=np.concatenate(patches)
    ctree=cKDTree(samples)
    close,j=ctree.query(V[used],k=1,workers=2)
    keep=np.flatnonzero(close<.12)
    if not len(keep):return 0
    vv=V[used[keep]]
    distances,ridx=cKDTree(P).query(vv,workers=2)
    # Fur is removed only when a sample of a designated garment panel is
    # close along the outward skin normal. This leaves bare areas, whiskers,
    # facial markings and tufts outside trim unchanged.
    d,ix=ctree.query(P[ridx],k=min(14,len(samples)),workers=2)
    if d.ndim==1:d=d[:,None];ix=ix[:,None]
    offsets=samples[ix]-P[ridx,None]
    height=(offsets*N[ridx,None]).sum(2)
    perp=np.sqrt(np.clip(d*d-height*height,0,None))
    cover=((height>-.015)&(height<.13)&(perp<.017)).any(1)
    who=np.unique(ct[keep[cover]])
    rem=np.isin(ct[ii[F[:,0]]],who)
    if np.any(rem) and not np.all(rem):
        prim['indices']=g.put(F[~rem].ravel(),5125,'SCALAR',34963)
    return int(rem.sum())

def expanded_patches(P,F):
    # Barycentric samples on actual cloth triangles rather than the bounds.
    t=P[F];length=np.max(np.linalg.norm(t-np.roll(t,1,axis=1),axis=2),axis=1)
    dense=t[length>.065]
    v=[P,t.mean(1),(.5*(t+np.roll(t,1,axis=1))).reshape(-1,3)]
    if len(dense):
        for a in np.arange(.1,.91,.13):
            for b in np.arange(.1,1-a,.13):
                v.append(dense[:,0]*a+dense[:,1]*b+dense[:,2]*(1-a-b))
    return np.concatenate(v)

def compact(g):
    """Retain only referenced binary views/accessors, including sparse data."""
    d=g.doc;access=[];views=[]
    for m in d['meshes']:
        for p in m['primitives']:
            if 'indices' in p:access.append((p,'indices'))
            access.extend((p['attributes'],k) for k in p['attributes'])
            access.extend((z,k) for z in p.get('targets',[]) for k in z)
    for s in d.get('skins',[]):access.append((s,'inverseBindMatrices'))
    for a in d.get('animations',[]):
        for s in a['samplers']:access.extend([(s,'input'),(s,'output')])
    for x in d.get('images',[]):
        if 'bufferView' in x:views.append((x,'bufferView'))
    old=d['accessors'];need=sorted({x[k] for x,k in access});d['accessors']=[old[i] for i in need]
    mp={i:j for j,i in enumerate(need)}
    for x,k in access:x[k]=mp[x[k]]
    for x in d['accessors']:
        if 'bufferView' in x:views.append((x,'bufferView'))
        for part in x.get('sparse',{}).values():
            if isinstance(part,dict) and 'bufferView' in part:views.append((part,'bufferView'))
    old=d['bufferViews'];need=sorted({x[k] for x,k in views});d['bufferViews']=[old[i] for i in need]
    mp={i:j for j,i in enumerate(need)}
    for x,k in views:x[k]=mp[x[k]]
    out=bytearray()
    for v in d['bufferViews']:
        s=v.get('byteOffset',0);out.extend(b'\0'*(-len(out)%4));v['byteOffset']=len(out);out.extend(g.buf[s:s+v['byteLength']])
    g.buf=out

def merge(base_path, outfit_path, path, outfit_only=False, mask=True, compacted=False):
    g=GLB(base_path)
    if outfit_path is None:
        if outfit_only:raise ValueError('Classic is represented by the shared base and has no overlay.')
        g.doc['extras']={**g.doc.get('extras',{}),'wardrobeVariant':'01-classic'}
        g.save(path)
        return {'style':'01-classic','parts':0,'motion_correctives':0,'fur_triangles_masked':0}
    o=GLB(outfit_path)
    d=g.doc; s=d['skins'][0]; joints={d['nodes'][i]['name']:k for k,i in enumerate(s['joints'])}
    # Find base body via the mesh node and infer its baked-corrective target count.
    base_node=24; skeleton=35; b=d['meshes'][d['nodes'][base_node]['mesh']]; src=b['primitives'][0]; A=src['attributes']
    P=g.get(A['POSITION']);N=g.get(A['NORMAL']);J=g.get(A['JOINTS_0']);W=g.get(A['WEIGHTS_0'])
    weights=np.zeros((len(P),len(joints)));np.add.at(weights,(np.arange(len(P))[:,None],J),W)
    # A sleeveless coat and its trim must never follow a passing arm.
    # Disjoint skin zones avoid accidentally sampling the original gopher's
    # arm near an armhole. Sleeve pieces have their own eligible pool.
    zones={}
    for z,js in [('torso',[0,1,2,3,4]),('left',[2,3,4,9,10,11,18,20]),('right',[2,3,4,12,13,14,19,21])]:
        allow=np.asarray(js)
        strength=weights[:,allow].sum(1)
        if z=='torso':keep=strength>.84
        else:
            limb=weights[:,allow[3:]].sum(1)
            keep=(strength>.83)&(limb>.20)
        ids=np.flatnonzero(keep)
        Wz=np.zeros_like(weights[ids]);Wz[:,allow]=weights[ids[:,None],allow]
        Wz/=np.maximum(1e-8,Wz.sum(1,keepdims=True))
        zones[z]=(ids,cKDTree(P[ids]),Wz)
    nt=len(src.get('targets',[]))
    dp=np.array([g.get(t['POSITION']) for t in src.get('targets',[])])
    # Stand-alone overlays keep the exact joint transforms/inverse binds, but
    # drop the base drawables and its original mesh animation channels.
    if outfit_only:
        for n in d['nodes']:
            for k in ('mesh','skin','weights'):n.pop(k,None)
        d['meshes']=[];d['materials']=[];d['images']=[];d['textures']=[];d['samplers']=[]
        d['animations']=[];d['extensionsUsed']=[];d.pop('extensionsRequired',None)
    mat=copy_materials(g,o)
    raw=[];patches=[];parts=[];zero_cache={}
    for node,M,extras,mesh in walk(o):
        label=node.get('name',mesh.get('name','Costume piece'))
        binding=str(extras.get('wardrobe_bind','AUTO')).strip()
        if binding not in joints and binding.upper() not in ('AUTO','AUTO-TORSO','AUTO-SLEEVE'):
            raise ValueError(f'{label}: unknown wardrobe_bind={binding!r}; expected AUTO or one of {list(joints)}')
        matte=str(extras.get('wardrobe_mask','')).strip().lower()
        parts.append({'part':label,'bind':binding,'mask':matte})
        for p in mesh['primitives']:
            if p.get('mode',4)!=4:raise ValueError(f'{label}: triangulated GLTF mesh required')
            a=p['attributes']
            v=o.get(a['POSITION'])@M[:3,:3].T+M[:3,3]
            f=(o.get(p['indices']).reshape(-1,3) if 'indices' in p else np.arange(len(v)).reshape(-1,3)).astype('i')
            no=unit(o.get(a['NORMAL'])@np.linalg.inv(M[:3,:3])) if 'NORMAL' in a else normals(v,f)
            if np.linalg.det(M[:3,:3])<0:f=f[:,[0,2,1]]
            if binding.upper().startswith('AUTO'):
                sleeve=binding.upper()=='AUTO-SLEEVE' or (binding.upper()=='AUTO' and any(k in label.lower() for k in ('sleeve','cuff','signal orange arm panel')))
                zone=('left' if v[:,0].mean()<0 else 'right') if sleeve else 'torso'
                ids,ztree,Wz=zones[zone]
                jj,ww,blend=auto_fit(v,no,ztree,N[ids],Wz)
                jj=ids[jj]
                jjkeys=np.argpartition(-blend,3,axis=1)[:,:4]
                vals=np.take_along_axis(blend,jjkeys,axis=1);vals/=np.maximum(1e-10,vals.sum(1)[:,None])
            else:
                jjkeys=np.full((len(v),4),joints[binding]);vals=np.zeros((len(v),4));vals[:,0]=1
                jj=None
            if matte in ('torso','head','coat','fur','yes','true') and mask and not outfit_only:
                patches.append(expanded_patches(v,f))
            attrs={'POSITION':g.put(v,target=34962,bounds=True),'NORMAL':g.put(no,target=34962),'JOINTS_0':g.put(jjkeys,5123,'VEC4',34962),
                   'WEIGHTS_0':g.put(vals,5126,'VEC4',34962)}
            for k,i in a.items():
                if k.startswith('TEXCOORD_') or k.startswith('COLOR_'):
                    gtype=o.doc['accessors'][i]['type'];attrs[k]=g.put(o.get(i),5126,gtype,34962)
                elif k=='TANGENT':
                    tang=o.get(i);tang[:,:3]=unit(tang[:,:3]@M[:3,:3].T)
                    attrs[k]=g.put(tang,5126,'VEC4',34962)
            q={'attributes':attrs,'indices':g.put(f.ravel(),5125,'SCALAR',34963)}
            if 'material' in p:q['material']=p['material']+mat
            # Use the same morph weights as the base (copied by sampler).
            # Each primitive retains the same target count, including rigid
            # hardware with explicitly sparse zero displacements.
            if not outfit_only and nt:
                if jj is None:
                    if len(v) not in zero_cache:zero_cache[len(v)]=g.put(np.zeros_like(v),bounds=True,sparse=True)
                    q['targets']=[{'POSITION':zero_cache[len(v)]} for _ in dp]
                else:q['targets']=[{'POSITION':g.put(np.einsum('ij,ijk->ik',ww,u[jj]),bounds=True,sparse=True)} for u in dp]
            raw.append(q)
    if not raw:raise ValueError('Outfit contains no mesh.')
    masks=mask_fur(g,patches,P,N) if mask and not outfit_only else 0
    label=Path(outfit_path).stem
    j=len(d['nodes']);m=len(d['meshes'])
    desc={'name':f'Wardrobe • {label}','primitives':raw,'extras':{'pieces':parts}}
    if not outfit_only and nt:
        desc['weights']=copy.deepcopy(b['weights'])
        desc['extras']['targetNames']=copy.deepcopy(b.get('extras',{}).get('targetNames',[f'Body {k}' for k in range(nt)]))
    d['meshes'].append(desc)
    d['nodes'].append({'name':f'Wardrobe • {label}','mesh':m,'skin':0,'extras':{'wardrobeVariant':label}})
    d['nodes'][skeleton]['children'].append(j)
    if not outfit_only and nt:
        for a in d['animations']:
            cc=next((c for c in a['channels'] if c['target']=={'node':base_node,'path':'weights'}),None)
            if cc:a['channels'].append({'sampler':cc['sampler'],'target':{'node':j,'path':'weights'}})
    d.setdefault('extras',{}).update(wardrobeVariant=label,sourceRig='Classic Gopher')
    if outfit_only or compacted:compact(g)
    g.save(path)
    return {'style':label,'parts':len(parts),'primitives':len(raw),'motion_correctives':nt if not outfit_only else 0,'fur_triangles_masked':masks}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('base',type=Path)
    p.add_argument('outfit',help='Raw outfit-only GLB, or 01-classic')
    p.add_argument('output',type=Path)
    p.add_argument('--overlay-only',action='store_true',help='Export the standalone rigged clothing geometry without the gopher body.')
    p.add_argument('--no-fur-mask',action='store_true')
    p.add_argument('--compact',action='store_true')
    args=p.parse_args();args.output.parent.mkdir(parents=True,exist_ok=True)
    print(json.dumps(merge(args.base,None if args.outfit=='01-classic' else Path(args.outfit),args.output,args.overlay_only,not args.no_fur_mask,args.compact)))
if __name__=='__main__':main()
