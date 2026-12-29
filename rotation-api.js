(() => {
  const c = window.ROTATION_CONFIG || {};
  const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(c.url||'') && /^sb_publishable_/.test(c.publicKey||'') && /^[0-9a-f-]{36}$/i.test(c.ownerId||'') && !/^https:\/\/TON-/i.test(c.url);
  const base = (c.url||'').replace(/\/$/,'');
  async function request(path, options={}, token) {
    if(!configured) throw Error('Supabase n’est pas encore configuré.');
    const res=await fetch(base+path,{...options,headers:{apikey:c.publicKey,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(options.headers||{})},cache:'no-store',signal:AbortSignal.timeout(12000)});
    const raw=await res.text(); let data;try{data=raw?JSON.parse(raw):null}catch{data=null}
    if(!res.ok) throw Error(data?.msg||data?.message||data?.error_description||('Erreur HTTP '+res.status));
    return data;
  }
  async function list(){
    const rows=[];for(let offset=0;;offset+=500){const part=await request('/rest/v1/rotation_edits?select=*&order=album_key&limit=500&offset='+offset);rows.push(...part);if(part.length<500)return rows;}
  }
  const cleanURL=v=>{if(typeof v!=='string'||!v)return '';try{const u=new URL(v);return u.protocol==='https:'?u.href:''}catch{return ''}};
  function safeAlbumLinks(value){
    const out={};for(const [k,v] of Object.entries(value||{})){const url=cleanURL(v);if(!url)continue;const u=new URL(url);
    if(k==='spotify'&&u.hostname==='open.spotify.com'&&/^\/album\/[A-Za-z0-9]+\/?$/.test(u.pathname))out[k]=u.origin+u.pathname;
    if(k==='deezer'&&['deezer.com','www.deezer.com'].includes(u.hostname)&&/^\/(?:[a-z]{2}\/)?album\/\d+\/?$/.test(u.pathname))out[k]=u.origin+u.pathname;
    if(k==='apple'&&u.hostname==='music.apple.com'&&/\/album\//.test(u.pathname))out[k]=u.origin+u.pathname;
    }return out;
  }
  const baseAlbums=()=>window.ROTATION_BASE.map((x,i)=>({...x,id:'base-'+i,year:window.ROTATION_META[i][0],genre:window.ROTATION_META[i][1],subgenre:window.ROTATION_META[i][2],review:'',deleted:false}));
  function merge(rows,includeDeleted=false){
    const map=new Map(baseAlbums().map(x=>[x.id,x]));
    for(const row of rows){
      const original=map.get(row.album_key);if(!original&&!/^new-[0-9a-f-]{36}$/.test(row.album_key))continue;
      const p=row.patch||{}, x={...(original||{id:row.album_key,a:'',t:'',r:3,c:'',d:'',year:null,genre:'',subgenre:''})};
      for(const field of ['a','t','genre','subgenre']) if(typeof p[field]==='string')x[field]=p[field].slice(0,200);
      if(Number.isFinite(p.r)&&p.r>=.5&&p.r<=5&&Number.isInteger(p.r*2))x.r=p.r;
      if(p.year===null||(Number.isInteger(p.year)&&p.year>=1900&&p.year<=2100))x.year=p.year;
      if(typeof p.cover==='string'&&cleanURL(p.cover)){x.c=cleanURL(p.cover);x.d=x.c}
      x.links=safeAlbumLinks(p.links);
      x.review=typeof row.review==='string'?row.review:'';x.deleted=row.deleted===true;
      if(x.a.trim()&&x.t.trim())map.set(x.id,x);
    }
    return [...map.values()].filter(x=>includeDeleted||!x.deleted);
  }
  window.RotationAPI={configured,ownerId:c.ownerId,baseAlbums,merge,list,cleanURL,
    login:(email,password)=>request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})}),
    refresh:token=>request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:token})}),
    logout:token=>request('/auth/v1/logout',{method:'POST'},token),
    save:(row,token)=>request('/rest/v1/rotation_edits?on_conflict=album_key',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(row)},token)
  };
})();
