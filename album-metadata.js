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
  // Same vocabulary as the manual classification of the 345 original albums.
  Object.assign(groups.Rap,{'hiphop':'','hip hop and rap':'','hip hop francais':'','rap hip hop':'','hip hop us':'','conscious':'Rap conscient','conscious rap':'Rap conscient','rap conscient':'Rap conscient','melodic hip hop':'Rap mélodique','rap melodique':'Rap mélodique','trap melodique':'Trap mélodique','alternative rap':'Rap alternatif','rap alternatif':'Rap alternatif','experimental rap':'Rap expérimental','rap experimental':'Rap expérimental','east coast':'Rap East Coast','west coast':'Rap West Coast','southern rap':'Rap sudiste','dirty south':'Rap sudiste','gospel rap':'Rap gospel','christian hip hop':'Rap gospel','rap gospel':'Rap gospel','soul rap':'Rap soul','hip hop soul':'Rap soul','rap soul':'Rap soul','rap psychedelique':'Rap psychédélique','rap industriel':'Rap industriel','industrial rap':'Rap industriel','boom bap rap':'Boom bap','cloudrap':'Cloud rap','instrumental hip hop':'Hip-hop instrumental','abstract hip hop':'Rap expérimental','uk hip hop':'','gangsta':'Gangsta rap'});
  Object.assign(groups.Pop,{'pop alternative':'Pop alternative','pop psychedelique':'Pop psychédélique','pop experimentale':'Pop expérimentale','pop baroque':'Pop baroque','electro pop':'Electropop','synth pop':'Synthpop','pop dance':'Dance pop','artpop':'Art pop','independent pop':'Indie pop','indie':'Indie pop','pop indie':'Indie pop'});
  delete groups.Pop.indie; // Indie alone is not a genre.
  Object.assign(groups.Rock,{'alternative':'','rock alternatif':'Rock alternatif','rock progressif':'Rock progressif','prog rock':'Rock progressif','rock psychedelique':'Rock psychédélique','psychedelic':'Rock psychédélique','rock experimental':'Rock expérimental','rock electronique':'Rock électronique','rock gothique':'Rock gothique','goth rock':'Rock gothique','rock independant':'Indie rock','indie rock':'Indie rock','glam':'Glam rock','prog':'Rock progressif'});
  delete groups.Rock.alternative; // Apple Alternative can be pop, rock, rap or electronic.
  delete groups.Rock.psychedelic; // Ambiguous without the parent genre.
  Object.assign(groups['R&B / Soul'],{'rnb soul':'','r b contemporain':'R&B contemporain','r b alternatif':'R&B alternatif','alternative rnb':'R&B alternatif','contemporary rnb':'R&B contemporain','rnb swing':'R&B contemporain','neo soul':'Neo-soul','soul psychedelique':'Soul psychédélique','funk soul':'','soul funk':'','new jack swing':'New jack swing','soul pop':'Soul','rhythm blues':'','rhythm n blues':''});
  Object.assign(groups['Électronique'],{'electronique':'','electro':'','musique electronique':'','electronic dance music':'','edm':'','dance electronic':'','dance electronique':'','french house':'French touch','electro house':'House','progressive house':'House','deep house':'House','experimental electronic':'Électronique expérimentale','electronic experimental':'Électronique expérimentale','synth pop':'Synthpop','synthpop':'Synthpop','synthwave':'Synthwave','breakbeat':'Breakbeat','trip hop':'Trip hop','drum n bass':'Drum and bass'});
  Object.assign(groups['Musique latino-américaine'],{'latin music':'','musique latino americaine':'','urbano latino':'','urbano':'','reggaeton':'Reggaeton','musica urbana':'','latin urban':'','hip hop latino':'','trap latin':'Trap latino'});
  Object.assign(groups['Bande originale'],{'original soundtrack':'','soundtrack music':'','stage screen':'','bande originale de film':'','score':'Musique de film'});
  Object.assign(groups.Folk,{'folk indie':'Indie folk','indie folk':'Indie folk','singer songwriter':'','auteur compositeur interprete':''});
  Object.assign(groups.Jazz,{'fusion':'Jazz fusion','jazz fusion':'Jazz fusion'});
  Object.assign(groups.Metal,{'nu metal':'Nu metal','new metal':'Nu metal'});
  groups['Chanson française']={'chanson francaise':'','french chanson':'','chanson':'','variete francaise':'','french pop':''};
  const lookup=new Map();
  for(const [g,tags] of Object.entries(groups))for(const [n,subgenre] of Object.entries(tags)){
    const k=norm(n),list=lookup.get(k)||[];list.push({genre:g,subgenre});lookup.set(k,list)
  }
  function classify(genres,tags,albumGenres=[]){
    const evidence=new Map();
    const add=(list,kind)=>{for(const entry of list||[]){
      const x=typeof entry==='string'?{name:entry}:entry;if(!x?.name)continue;
      const name=norm(x.name);if(!lookup.has(name))continue;
      const source=x.source||kind,count=Math.max(1,Number(x.count)||1);
      const weight=kind==='album'?(source==='Discogs'?Math.min(count,7)+4:10):kind==='genres'?2+Math.min(5,Math.log2(count+1)):1.5+Math.min(4,Math.log2(count+1));
      const key=name+'|'+source,prior=evidence.get(key);
      if(!prior||prior.weight<weight)evidence.set(key,{name,source,weight,album:kind==='album',variants:lookup.get(name)});
    }};
    add(genres,'genres');add(tags,'tags');add(albumGenres,'album');
    const items=[...evidence.values()];if(!items.length)return {genre:'',subgenre:'',labels:[]};
    const totals=new Map();
    for(const x of items)for(const v of x.variants){
      const o=totals.get(v.genre)||{specific:0,broad:0,album:0};
      if(v.subgenre)o.specific=Math.max(o.specific,x.weight);else o.broad=Math.max(o.broad,x.weight);
      if(x.album)o.album=Math.max(o.album,x.weight);
      totals.set(v.genre,o);
    }
    const score=o=>Math.max(o.specific,o.broad)+o.broad*.3+o.specific*.22+o.album*.16;
    const genre=[...totals].sort((a,b)=>score(b[1])-score(a[1]))[0][0];
    const subs=new Map();
    for(const x of items)for(const v of x.variants)if(v.genre===genre&&v.subgenre){
      // A precise tag from the selected album can prevail over generic store categories.
      const o=subs.get(v.subgenre)||{weight:0,sources:new Set()};o.weight=Math.max(o.weight,x.weight);o.sources.add(x.source);subs.set(v.subgenre,o)
    }
    const sub=[...subs].sort((a,b)=>(b[1].weight+b[1].sources.size*.5)-(a[1].weight+a[1].sources.size*.5))[0];
    return {genre,subgenre:sub?.[0]||'',labels:[...new Set(items.sort((a,b)=>b.weight-a.weight).map(x=>x.name))].slice(0,8)};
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
    const existing=(window.ROTATION_BASE||[]).findIndex(x=>same(x.a,item.a)&&same(x.t,item.t));
    const prior=existing>=0?window.ROTATION_META?.[existing]:null;
    const classification=prior?.[1]?{genre:prior[1],subgenre:prior[2]||'',labels:[]}:classify(genres,tags,d.albumGenres||[]);
    return {...item,mbid:d.mbid||item.mbid||'',year:d.year||item.year,...classification,genreSources:d.genreSources||[],cover:covers[0]||'',covers,links,partial};
  }
  window.RotationMetadata={search,details,classify,localMatch,albumLinks,cover,uuid};
})();
