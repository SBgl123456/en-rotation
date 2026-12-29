/* Métadonnées publiques, sans identifiant de connexion ni accès aux extraits audio. */
(() => {
  'use strict';
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const compact=s=>norm(s).replace(/ /g,'');
  const ed=s=>norm(s).replace(/\b(?:deluxe edition|deluxe|expanded edition|remastered|remaster|anniversary edition|bonus track version)\b/g,'').replace(/\b(?:19|20)\d{2}\b$/,'').trim();
  const same=(a,b)=>compact(a)===compact(b);
  const localMatch=(a,b)=>same(a.a,b.a)&&(same(a.t,b.t)||(ed(a.t)&&ed(a.t)===ed(b.t)));
  const cover=id=>uuid.test(id)?'https://coverartarchive.org/release-group/'+id+'/front-500':'';
  async function edgeRequest(body,jwt,signal){
    const c=window.ROTATION_CONFIG||{};
    if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(c.url||'')||!c.publicKey||!jwt)throw Error('Configuration ou connexion manquante.');
    const res=await fetch(c.url.replace(/\/$/,'')+'/functions/v1/album-metadata',{
      method:'POST',headers:{apikey:c.publicKey,Authorization:'Bearer '+jwt,'Content-Type':'application/json'},
      body:JSON.stringify(body),credentials:'omit',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(25000)]):AbortSignal.timeout(25000)
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok){
      if(res.status===404)throw Error('Installe d’abord la fonction album-metadata dans Supabase.');
      if(res.status===401||res.status===403)throw Error('Accès refusé : reconnecte-toi et vérifie l’UID dans Supabase.');
      throw Error(data.error||'Recherche indisponible ('+res.status+').');
    }
    return data;
  }
  async function search(a,t,signal,jwt){
    const r=await edgeRequest({action:'search',artist:a.trim(),title:t.trim()},jwt,signal);
    return (Array.isArray(r.items)?r.items:[]).filter(x=>x&&typeof x.a==='string'&&typeof x.t==='string'&&(uuid.test(x.id)||/^(itunes|deezer)-[0-9]+$/.test(x.id)));
  }
  // Mappings conçus pour les genres déjà utilisés dans En rotation ; aucun tag d'artiste inventé.
  const groups={
    'Rap':{'hip hop':'','hip hop music':'','hip hop rap':'','rap francais':'','hip hop rap francais':'','rap':'','trap':'Trap','melodic trap':'Trap mélodique','drill':'Drill','uk drill':'Drill','cloud rap':'Cloud rap','boom bap':'Boom bap','conscious hip hop':'Rap conscient','political hip hop':'Rap conscient','alternative hip hop':'Rap alternatif','experimental hip hop':'Rap expérimental','gangsta rap':'Gangsta rap','east coast hip hop':'Rap East Coast','west coast hip hop':'Rap West Coast','g funk':'G-funk','pop rap':'Pop rap','emo rap':'Emo rap','jazz rap':'Jazz rap','southern hip hop':'Rap sudiste','rage':'Rage rap','rage rap':'Rage rap','psychedelic hip hop':'Rap psychédélique','industrial hip hop':'Rap industriel','french hip hop':'','french rap':'','melodic rap':'Rap mélodique'},
    'Pop':{'pop':'','musique pop':'','art pop':'Art pop','alternative pop':'Pop alternative','avant pop':'Pop expérimentale','electropop':'Electropop','dream pop':'Dream pop','psychedelic pop':'Pop psychédélique','synth pop':'Synthpop','synthpop':'Synthpop','dance pop':'Dance pop','baroque pop':'Pop baroque','pop rock':'Pop rock','indie pop':'Indie pop','funk pop':'Funk pop','experimental pop':'Pop expérimentale'},
    'Rock':{'rock':'','musique rock':'','glam rock':'Glam rock','alternative rock':'Rock alternatif','indie rock':'Indie rock','blues rock':'Blues rock','progressive rock':'Rock progressif','funk rock':'Funk rock','grunge':'Grunge','gothic rock':'Rock gothique','experimental rock':'Rock expérimental','electronic rock':'Rock électronique','rap rock':'Rap rock','psychedelic rock':'Rock psychédélique','hard rock':'Hard rock','punk rock':'Punk rock','post punk':'Post-punk','shoegaze':'Shoegaze'},
    'R&B / Soul':{'r b':'','r b soul':'','r b et soul':'','rhythm and blues':'','rnb':'','contemporary r b':'R&B contemporain','alternative r b':'R&B alternatif','neo soul':'Neo-soul','soul':'Soul','funk':'Funk','sophisti pop':'Sophisti-pop','psychedelic soul':'Soul psychédélique','smooth soul':'Soul'},
    'Électronique':{'electronic':'','electronica':'','electronic music':'','musique electronique':'','dance':'','musique dance':'','disco':'Disco','french house':'French touch','french touch':'French touch','house':'House','techno':'Techno','ambient':'Ambient','idm':'IDM','trip hop':'Trip hop','drum and bass':'Drum and bass','downtempo':'Downtempo'},
    'Folk':{'folk':'','indie folk':'Indie folk','contemporary folk':'Folk contemporain','folk rock':'Folk rock'},
    'Metal':{'metal':'','heavy metal':'Heavy metal','nu metal':'Nu metal','alternative metal':'Metal alternatif','death metal':'Death metal','black metal':'Black metal','thrash metal':'Thrash metal','progressive metal':'Metal progressif'},
    'Musique latino-américaine':{'latin':'','latino':'','musique latine':'','latin pop':'Pop latino','reggaeton':'Reggaeton','latin trap':'Trap latino','trap latino':'Trap latino','salsa':'Salsa','bachata':'Bachata'},
    'Jazz':{'jazz':'','jazz fusion':'Jazz fusion','smooth jazz':'Smooth jazz','bebop':'Bebop','free jazz':'Free jazz','cool jazz':'Cool jazz'},
    'Blues':{'blues':'','electric blues':'Blues électrique'},
    'Country':{'country':'','country pop':'Country pop','outlaw country':'Outlaw country','americana':'Americana'},
    'Reggae':{'reggae':'','dub':'Dub','dancehall':'Dancehall'},
    'Bande originale':{'soundtrack':'','bande originale':'','musique de film':'','film score':'Musique de film','video game music':'Musique de jeu vidéo'},
    'Classique':{'classical':'','classical music':'','musique classique':'','baroque':'Baroque','romantic':'Romantique'}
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
  async function details(item,signal,jwt){
    let d={},partial=false;
    try{d=(await edgeRequest({action:'detail',item},jwt,signal)).details||{}}
    catch(e){if(signal?.aborted)throw e;partial=true}
    const genres=[...(item.genres||[]),...(d.genres||[])],tags=[...(item.tags||[]),...(d.tags||[])];
    const covers=[...new Set([item.cover,...(item.covers||[]),...(d.covers||[])].filter(Boolean))];
    const links={...(item.links||{}),...(d.links||{})};
    return {...item,mbid:d.mbid||item.mbid||'',year:d.year||item.year,...classify(genres,tags),cover:covers[0]||'',covers,links,partial};
  }
  window.RotationMetadata={search,details,classify,localMatch,albumLinks,cover,uuid};
})();
