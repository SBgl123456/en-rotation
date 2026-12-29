/* Métadonnées publiques, sans identifiant de connexion ni accès aux extraits audio. */
(() => {
  'use strict';
  const base='https://musicbrainz.org/ws/2/';
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const compact=s=>norm(s).replace(/ /g,'');
  const ed=s=>norm(s).replace(/\b(?:deluxe edition|deluxe|expanded edition|remastered|remaster|anniversary edition|bonus track version)\b/g,'').replace(/\b(?:19|20)\d{2}\b$/,'').trim();
  const same=(a,b)=>compact(a)===compact(b);
  const localMatch=(a,b)=>same(a.a,b.a)&&(same(a.t,b.t)||(ed(a.t)&&ed(a.t)===ed(b.t)));
  const quote=s=>'"'+String(s).replace(/[\\"]/g,'\\$&')+'"';
  function queryField(field,value){
    const tokens=norm(value).split(' ').filter(Boolean);
    const prefix=tokens.length?field+':('+tokens.map((t,i)=>t+(i===tokens.length-1&&t.length>=2?'*':'')).join(' AND ')+')':'';
    return '('+field+':'+quote(value)+(prefix?' OR '+prefix:'')+')';
  }
  const year=d=>{const y=Number(String(d||'').slice(0,4));return Number.isInteger(y)&&y>=1900&&y<=2100?y:null};
  const cover=id=>uuid.test(id)?'https://coverartarchive.org/release-group/'+id+'/front-500':'';
  let queue=Promise.resolve(),last=0;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  function request(path,signal){
    const run=async()=>{if(signal?.aborted)throw new DOMException('Aborted','AbortError');await wait(Math.max(0,last+1150-Date.now()));if(signal?.aborted)throw new DOMException('Aborted','AbortError');last=Date.now();
      const res=await fetch(base+path,{headers:{Accept:'application/json'},signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000),credentials:'omit'});
      if(!res.ok)throw Error(res.status===503||res.status===429?'Catalogue occupé, réessaie dans quelques instants.':'Recherche indisponible ('+res.status+').');
      return res.json();
    };
    const next=queue.then(run,run);queue=next.catch(()=>{});return next;
  }
  function credit(x){return (x['artist-credit']||[]).map(v=>(v.name||v.artist?.name||'')+(v.joinphrase||'')).join('').trim()}
  function candidate(x){return {id:x.id,a:credit(x),t:x.title,year:year(x['first-release-date']),type:x['primary-type']||'',secondary:(x['secondary-types']||[]).join(' · '),note:x.disambiguation||'',tags:x.tags||[],genres:x.genres||[],score:Number(x.score||0),cover:cover(x.id)}}
  async function search(a,t,signal){
    a=a.trim();t=t.trim();if(a.length<2&&t.length<2)return [];
    const query=[a?queryField('artistname',a):'',t?queryField('releasegroup',t):''].filter(Boolean).join(' AND ');
    const r=await request('release-group?fmt=json&limit=18&query='+encodeURIComponent(query),signal);
    const list=(r['release-groups']||[]).filter(x=>uuid.test(x.id)&&x.title&&credit(x)&&['Album','EP','Single','Other','Broadcast',''].includes(x['primary-type']||'')).map(candidate);
    return list.sort((x,y)=>rank(y,a,t)-rank(x,a,t)).slice(0,8);
  }
  function rank(x,a,t){return x.score+(a&&same(x.a,a)?100:0)+(t&&same(x.t,t)?150:0)+(x.type==='Album'?25:0)-(x.secondary.includes('Compilation')?5:0);}
  // Mappings conçus pour les genres déjà utilisés dans En rotation ; aucun tag d'artiste inventé.
  const groups={
    'Rap':{'hip hop':'','hip hop music':'','hip hop rap':'','rap':'','trap':'Trap','melodic trap':'Trap mélodique','drill':'Drill','uk drill':'Drill','cloud rap':'Cloud rap','boom bap':'Boom bap','conscious hip hop':'Rap conscient','political hip hop':'Rap conscient','alternative hip hop':'Rap alternatif','experimental hip hop':'Rap expérimental','gangsta rap':'Gangsta rap','east coast hip hop':'Rap East Coast','west coast hip hop':'Rap West Coast','g funk':'G-funk','pop rap':'Pop rap','emo rap':'Emo rap','jazz rap':'Jazz rap','southern hip hop':'Rap sudiste','rage':'Rage rap','rage rap':'Rage rap','psychedelic hip hop':'Rap psychédélique','industrial hip hop':'Rap industriel','french hip hop':'','french rap':'','melodic rap':'Rap mélodique'},
    'Pop':{'pop':'','art pop':'Art pop','alternative pop':'Pop alternative','avant pop':'Pop expérimentale','electropop':'Electropop','dream pop':'Dream pop','psychedelic pop':'Pop psychédélique','synth pop':'Synthpop','synthpop':'Synthpop','dance pop':'Dance pop','baroque pop':'Pop baroque','pop rock':'Pop rock','indie pop':'Indie pop','funk pop':'Funk pop','experimental pop':'Pop expérimentale'},
    'Rock':{'rock':'','glam rock':'Glam rock','alternative rock':'Rock alternatif','indie rock':'Indie rock','blues rock':'Blues rock','progressive rock':'Rock progressif','funk rock':'Funk rock','grunge':'Grunge','gothic rock':'Rock gothique','experimental rock':'Rock expérimental','electronic rock':'Rock électronique','rap rock':'Rap rock','psychedelic rock':'Rock psychédélique','hard rock':'Hard rock','punk rock':'Punk rock','post punk':'Post-punk','shoegaze':'Shoegaze'},
    'R&B / Soul':{'r b':'','rhythm and blues':'','rnb':'','contemporary r b':'R&B contemporain','alternative r b':'R&B alternatif','neo soul':'Neo-soul','soul':'Soul','funk':'Funk','sophisti pop':'Sophisti-pop','psychedelic soul':'Soul psychédélique','smooth soul':'Soul'},
    'Électronique':{'electronic':'','electronica':'','electronic music':'','disco':'Disco','french house':'French touch','french touch':'French touch','house':'House','techno':'Techno','ambient':'Ambient','idm':'IDM','trip hop':'Trip hop','drum and bass':'Drum and bass','downtempo':'Downtempo'},
    'Folk':{'folk':'','indie folk':'Indie folk','contemporary folk':'Folk contemporain','folk rock':'Folk rock'},
    'Metal':{'metal':'','heavy metal':'Heavy metal','nu metal':'Nu metal','alternative metal':'Metal alternatif','death metal':'Death metal','black metal':'Black metal','thrash metal':'Thrash metal','progressive metal':'Metal progressif'},
    'Musique latino-américaine':{'latin':'','latin pop':'Pop latino','reggaeton':'Reggaeton','latin trap':'Trap latino','trap latino':'Trap latino','salsa':'Salsa','bachata':'Bachata'},
    'Jazz':{'jazz':'','jazz fusion':'Jazz fusion','smooth jazz':'Smooth jazz','bebop':'Bebop','free jazz':'Free jazz','cool jazz':'Cool jazz'},
    'Blues':{'blues':'','electric blues':'Blues électrique'},
    'Country':{'country':'','country pop':'Country pop','outlaw country':'Outlaw country','americana':'Americana'},
    'Reggae':{'reggae':'','dub':'Dub','dancehall':'Dancehall'},
    'Bande originale':{'soundtrack':'','film score':'Musique de film','video game music':'Musique de jeu vidéo'},
    'Classique':{'classical':'','classical music':'','baroque':'Baroque','romantic':'Romantique'}
  };
  const lookup=new Map();for(const [g,tags] of Object.entries(groups))for(const [n,s] of Object.entries(tags))lookup.set(n,{genre:g,subgenre:s});
  function classify(genres,tags){
    const entries=new Map();
    for(const [list,kind] of [[tags||[],0],[genres||[],1]])for(const x of list){
      const name=norm(x.name);if(!lookup.has(name))continue;
      const count=Math.max(1,Number(x.count)||1);const prev=entries.get(name);
      const weight=count*(kind?1.15:1);if(!prev||weight>prev.weight)entries.set(name,{...lookup.get(name),name,weight,confirmed:!!kind});
    }
    const items=[...entries.values()].sort((a,b)=>b.weight-a.weight);
    if(!items.length)return {genre:'',subgenre:'',labels:[]};
    const totals=new Map();for(const x of items)totals.set(x.genre,Math.max(totals.get(x.genre)||0,x.weight));
    const genre=[...totals].sort((a,b)=>b[1]-a[1])[0][0];
    const sub=items.find(x=>x.genre===genre&&x.subgenre&&x.weight>=Math.max(1,totals.get(genre)*.22));
    return {genre,subgenre:sub?.subgenre||'',labels:items.slice(0,5).map(x=>x.name)};
  }
  function albumLinks(relations){
    const links={};
    for(const r of relations||[]){try{const u=new URL(r.url?.resource||'');if(u.protocol!=='https:')continue;
      if(u.hostname==='open.spotify.com'&&/^\/album\/[A-Za-z0-9]+\/?$/.test(u.pathname)&&!links.spotify)links.spotify=u.origin+u.pathname;
      if((u.hostname==='www.deezer.com'||u.hostname==='deezer.com')&&/^\/(?:[a-z]{2}\/)?album\/\d+\/?$/.test(u.pathname)&&!links.deezer)links.deezer=u.origin+u.pathname;
      if(u.hostname==='music.apple.com'&&/\/album\//.test(u.pathname)&&!links.apple)links.apple=u.origin+u.pathname;
    }catch{}}
    return links;
  }
  async function details(item,signal){
    const local=classify(item.genres,item.tags);let d;
    try{d=await request('release-group/'+item.id+'?inc=genres+tags+url-rels&fmt=json',signal)}
    catch(e){if(signal?.aborted)throw e;return {...item,...local,links:{},partial:true}}
    const result=classify(d.genres,d.tags);return {...item,year:year(d['first-release-date'])||item.year,...(result.genre?result:local),links:albumLinks(d.relations),partial:false};
  }
  window.RotationMetadata={search,details,classify,localMatch,albumLinks,cover,uuid};
})();
