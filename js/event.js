// WorkTrack — event.js : Jenis task "Event" (Perjalanan Dinas / Rapat-Diskusi)
// Menyatu tanpa mengubah tasks.js: menyuntik modal sendiri & membungkus renderTasks.
(function () {
  "use strict";

  window.EVENT_TYPE = "🗓️ Event";
  var PROVINCES = ["Aceh","Sumatera Utara","Sumatera Barat","Riau","Kepulauan Riau","Jambi","Sumatera Selatan","Kepulauan Bangka Belitung","Bengkulu","Lampung","DKI Jakarta","Jawa Barat","Banten","Jawa Tengah","DI Yogyakarta","Jawa Timur","Bali","Nusa Tenggara Barat","Nusa Tenggara Timur","Kalimantan Barat","Kalimantan Tengah","Kalimantan Selatan","Kalimantan Timur","Kalimantan Utara","Sulawesi Utara","Gorontalo","Sulawesi Tengah","Sulawesi Barat","Sulawesi Selatan","Sulawesi Tenggara","Maluku","Maluku Utara","Papua","Papua Barat","Papua Barat Daya","Papua Tengah","Papua Pegunungan","Papua Selatan"];

  /* ---------------- util ---------------- */
  function esc(s){return (""+(s==null?"":s)).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");}
  function U(){ return (window.USERS||[]); }
  function userName(id){ var u=U().find(function(x){return x.id===id;}); return u?u.name:""; }
  function task(id){ return (window.tasks||[]).find(function(t){return t.id===id;}); }
  function isEvent(t){ return t && (t.taskType===window.EVENT_TYPE); }
  function cu(){ return window.currentUser; }
  function isAdmin(){ return cu() && cu().role==="admin"; }
  function canManage(t){ return cu() && (cu().id===t.leadId || isAdmin()); } // leader/admin atur struktur
  function canEditItem(picId,t){ return cu() && (cu().id===picId || cu().id===t.leadId || isAdmin()); }
  function isKoor(){ return cu() && (cu().role==="koordinator" || cu().role==="admin"); }
  function teamUsers(){ return U().filter(function(u){return u.role!=="admin";}); } // PIC tidak termasuk Admin
  function userOptions(sel){
    return '<option value="">— pilih —</option>' + teamUsers().map(function(u){
      return '<option value="'+u.id+'"'+(sel===u.id?' selected':'')+'>'+esc(u.name)+(u.label?(" ("+esc(u.label)+")"):"")+'</option>';
    }).join("");
  }
  // PIC undangan: anggota tim + opsi "Via Sekretariat"
  function invitePicOptions(sel){
    return '<option value="">— pilih —</option>' + teamUsers().map(function(u){
      return '<option value="'+u.id+'"'+(sel===u.id?' selected':'')+'>'+esc(u.name)+(u.label?(" ("+esc(u.label)+")"):"")+'</option>';
    }).join("") + '<option value="SEKRE"'+(sel==="SEKRE"?' selected':'')+'>🏛️ Via Sekretariat</option>';
  }
  function inviteOwner(iv){ return (iv&&iv.picId==="SEKRE")? (iv.secretariatPicId||"") : (iv?iv.picId:""); }
  function userByName(name){
    var n=(""+(name||"")).toLowerCase().replace(/\s+/g," ").trim(); if(!n) return "";
    var hit=teamUsers().find(function(u){ return (""+u.name).toLowerCase().replace(/\s+/g," ").trim()===n; });
    if(hit) return hit.id;
    // kecocokan longgar: nama depan
    hit=teamUsers().find(function(u){ var un=(""+u.name).toLowerCase(); return un.indexOf(n)>-1 || n.indexOf(un.split(" ")[0])>-1; });
    return hit?hit.id:"";
  }
  function catLabel(c){ return c==="PERDIN"?"✈️ Perjalanan Dinas":(c==="RAPAT"?"🏛️ Rapat / Diskusi":"Event"); }
  function isHadir(confirmVal){ return !!confirmVal && (confirmVal.indexOf("hadir")>-1 || confirmVal==="Konfirmasi bersedia"); }

  /* ---------------- dropdown injection ---------------- */
  function ensureOption(selectId){
    var s=document.getElementById(selectId); if(!s) return;
    if(Array.prototype.some.call(s.options,function(o){return o.value===window.EVENT_TYPE;})) return;
    var o=document.createElement("option"); o.value=window.EVENT_TYPE; o.textContent="🗓️ Event (Perjalanan Dinas / Rapat)";
    s.appendChild(o);
  }
  function ensureAllOptions(){ ["propTaskType","taskTaskType","stTaskType"].forEach(ensureOption); }

  /* ---------------- modal HTML injection ---------------- */
  function injectModals(){
    if(document.getElementById("eventManageModal")) return;
    var wrap=document.createElement("div");
    wrap.innerHTML =
    '<div id="eventManageModal" class="fixed inset-0 bg-black/50 z-50 hidden items-center justify-center p-3 overflow-y-auto">'+
      '<div class="bg-white rounded-2xl w-full max-w-3xl my-6 max-h-[92vh] flex flex-col shadow-xl">'+
        '<div class="flex items-center justify-between p-4 border-b sticky top-0 bg-white rounded-t-2xl z-10">'+
          '<h3 id="evtManageHeader" class="font-bold text-slate-800 text-sm">🗓️ Kelola Event</h3>'+
          '<button onclick="window.closeModal(\'eventManageModal\')" class="text-slate-400 hover:text-slate-700 text-xl leading-none">&times;</button>'+
        '</div>'+
        '<div class="p-4 overflow-y-auto text-xs space-y-3">'+
          '<input type="hidden" id="evtManageTaskId">'+
          '<div id="evtBuilder"></div>'+
        '</div>'+
        '<div class="p-3 border-t sticky bottom-0 bg-white rounded-b-2xl flex gap-2">'+
          '<button onclick="window.closeModal(\'eventManageModal\')" class="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2.5 rounded-xl text-xs">Tutup</button>'+
          '<button onclick="window.saveEventStructure()" class="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 rounded-xl text-xs">💾 Simpan Rincian</button>'+
        '</div>'+
      '</div>'+
    '</div>'+
    '<div id="eventChecklistModal" class="fixed inset-0 bg-black/50 z-50 hidden items-center justify-center p-3 overflow-y-auto">'+
      '<div class="bg-white rounded-2xl w-full max-w-2xl my-6 max-h-[92vh] flex flex-col shadow-xl">'+
        '<div class="flex items-center justify-between p-4 border-b sticky top-0 bg-white rounded-t-2xl z-10">'+
          '<h3 id="evtCkHeader" class="font-bold text-slate-800 text-sm">📋 Persiapan Event</h3>'+
          '<button onclick="window.closeModal(\'eventChecklistModal\')" class="text-slate-400 hover:text-slate-700 text-xl leading-none">&times;</button>'+
        '</div>'+
        '<div class="p-4 overflow-y-auto text-xs space-y-3">'+
          '<input type="hidden" id="evtCkTaskId">'+
          '<div id="evtChecklist"></div>'+
        '</div>'+
        '<div class="p-3 border-t sticky bottom-0 bg-white rounded-b-2xl">'+
          '<button onclick="window.closeModal(\'eventChecklistModal\')" class="w-full bg-slate-800 hover:bg-slate-900 text-white font-semibold py-2.5 rounded-xl text-xs">Selesai</button>'+
        '</div>'+
      '</div>'+
    '</div>';
    document.body.appendChild(wrap);

    // delegation
    var b=document.getElementById("evtBuilder");
    b.addEventListener("input", onBuilderInput);
    b.addEventListener("change", onBuilderChange);
    b.addEventListener("click", onBuilderClick);
    var c=document.getElementById("evtChecklist");
    c.addEventListener("input", onChecklistInput);
    c.addEventListener("change", onChecklistChange);
  }

  /* ================= DRAFT (manage) ================= */
  var draft=null, draftTaskId=null;

  function blankInvite(){ return {id:"iv"+Math.random().toString(36).slice(2,8),instType:"PEM",instansiName:"",es1:"",es2:"",nama:"",jabatan:"",role:"PESERTA",picId:"",secretariatPicId:"",
    hasContact:false,cWa:false,cTelp:false,cEmail:false,wa:"",telp:"",email:"",contacted:false,confirm:"",mode:"",zoomSent:false}; }
  function blankAct(){ return {id:"ac"+Math.random().toString(36).slice(2,8),name:"",jenis:"FGD",instansi:"",picLokasi:"",invites:[]}; }
  function blankND(){ return {ndLink:"",kakLink:"",picId:"",done:false,status:"DRAFT",reqBy:"",reqAt:"",appBy:"",appAt:"",note:"",ndJadiLink:"",ndJadiDone:false}; }

  function initDraft(t){
    var e=t.event||{};
    draft={
      category:t.eventCategory||e.category||"",
      eventName:t.eventName||t.title||"",
      prov:e.prov||"", kota:e.kota||"",
      dayMode:e.dayMode||"count", dayCount:e.dayCount||2, startDate:e.startDate||"", endDate:e.endDate||"",
      firstDayMode:e.firstDayMode||"DEPART_ONLY", lastDayMode:e.lastDayMode||"RETURN_ONLY",
      days: (e.days? JSON.parse(JSON.stringify(e.days)) : [])
    };
    regenDays();
  }

  function computeCount(){
    if(draft.category==="RAPAT") return 1;
    if(draft.dayMode==="dates" && draft.startDate && draft.endDate){
      var a=new Date(draft.startDate), b=new Date(draft.endDate);
      var d=Math.round((b-a)/86400000)+1; return d>0?d:1;
    }
    var n=parseInt(draft.dayCount,10); return (n&&n>0)?n:1;
  }
  function dayLabel(i,total){
    if(draft.dayMode==="dates" && draft.startDate){
      var dt=new Date(draft.startDate); dt.setDate(dt.getDate()+i);
      return dt.toLocaleDateString("id-ID",{weekday:"short",day:"2-digit",month:"short",year:"numeric"});
    }
    return "Hari "+(i+1)+(total>1?(i===0?" (keberangkatan)":(i===total-1?" (kepulangan)":"")):"");
  }
  function hasActivity(i,total){
    if(draft.category==="RAPAT") return true;
    if(total===1) return draft.firstDayMode==="DEPART_PLUS" || draft.lastDayMode==="ACT_PLUS_RETURN";
    if(i===0) return draft.firstDayMode==="DEPART_PLUS";
    if(i===total-1) return draft.lastDayMode==="ACT_PLUS_RETURN";
    return true;
  }
  function regenDays(){
    var total=computeCount();
    var old=draft.days||[]; var nd=[];
    for(var i=0;i<total;i++){
      var act=hasActivity(i,total);
      var acts=(old[i]&&old[i].acts)?old[i].acts:[];
      nd.push({label:dayLabel(i,total),activity:act,acts:act?acts:[]});
    }
    draft.days=nd;
  }

  /* ---------- builder render ---------- */
  window.renderEventBuilder=function(){
    var el=document.getElementById("evtBuilder"); if(!el) return;
    var d=draft; var h="";

    // kategori
    h+='<div class="bg-slate-50 border rounded-xl p-3 space-y-2">'+
       '<div class="font-bold text-slate-700">1. Jenis Event</div>'+
       '<div class="flex gap-2">'+
         catBtn("PERDIN","✈️ Perjalanan Dinas")+catBtn("RAPAT","🏛️ Rapat / Diskusi")+
       '</div>'+
       '<div><label class="block font-semibold mb-1">Nama Kegiatan</label>'+
         '<input data-scope="root" data-f="eventName" value="'+esc(d.eventName)+'" class="w-full p-2 border rounded-lg" placeholder="Contoh: FGD Hilirisasi Rumput Laut di Maluku"></div>'+
       '</div>';

    if(!d.category){ el.innerHTML=h+'<div class="text-center text-slate-400 py-6">Pilih jenis event untuk melanjutkan.</div>'; return; }

    if(d.category==="PERDIN"){
      // tujuan
      h+='<div class="bg-slate-50 border rounded-xl p-3 space-y-2">'+
         '<div class="font-bold text-slate-700">2. Tujuan & Durasi</div>'+
         '<div class="grid grid-cols-2 gap-2">'+
           '<div><label class="block font-semibold mb-1">Provinsi</label><select data-scope="root" data-f="prov" class="w-full p-2 border rounded-lg bg-white"><option value="">— pilih —</option>'+
             PROVINCES.map(function(p){return '<option'+(d.prov===p?' selected':'')+'>'+esc(p)+'</option>';}).join("")+'</select></div>'+
           '<div><label class="block font-semibold mb-1">Kota/Kab <span class="text-slate-400 font-normal">(opsional)</span></label><input data-scope="root" data-f="kota" value="'+esc(d.kota)+'" class="w-full p-2 border rounded-lg"></div>'+
         '</div>'+
         // durasi
         '<div class="flex gap-2 pt-1">'+durBtn("count","Jumlah hari")+durBtn("dates","Rentang tanggal")+'</div>'+
         (d.dayMode==="count"
            ? '<div class="flex items-end gap-2"><div><label class="block font-semibold mb-1">Jumlah hari</label><input type="number" min="1" data-scope="root" data-f="dayCount" value="'+esc(d.dayCount)+'" class="w-24 p-2 border rounded-lg"></div></div>'
            : '<div class="grid grid-cols-2 gap-2"><div><label class="block font-semibold mb-1">Dari tanggal</label><input type="date" data-scope="root" data-f="startDate" value="'+esc(d.startDate)+'" class="w-full p-2 border rounded-lg"></div><div><label class="block font-semibold mb-1">Sampai tanggal</label><input type="date" data-scope="root" data-f="endDate" value="'+esc(d.endDate)+'" class="w-full p-2 border rounded-lg"></div></div>')+
         // first/last day mode
         '<div class="grid grid-cols-2 gap-2 pt-1">'+
           '<div><label class="block font-semibold mb-1">Hari pertama</label><select data-scope="root" data-f="firstDayMode" class="w-full p-2 border rounded-lg bg-white">'+
             '<option value="DEPART_ONLY"'+(d.firstDayMode==="DEPART_ONLY"?" selected":"")+'>Keberangkatan saja</option>'+
             '<option value="DEPART_PLUS"'+(d.firstDayMode==="DEPART_PLUS"?" selected":"")+'>Keberangkatan + Kegiatan</option></select></div>'+
           '<div><label class="block font-semibold mb-1">Hari terakhir</label><select data-scope="root" data-f="lastDayMode" class="w-full p-2 border rounded-lg bg-white">'+
             '<option value="RETURN_ONLY"'+(d.lastDayMode==="RETURN_ONLY"?" selected":"")+'>Kepulangan saja</option>'+
             '<option value="ACT_PLUS_RETURN"'+(d.lastDayMode==="ACT_PLUS_RETURN"?" selected":"")+'>Kegiatan + Kepulangan</option></select></div>'+
         '</div>'+
       '</div>';
    }

    // kegiatan per hari
    h+='<div class="space-y-2"><div class="font-bold text-slate-700">'+(d.category==="PERDIN"?"3. ":"2. ")+'Rincian Kegiatan</div>';
    d.days.forEach(function(day,di){
      h+='<div class="border rounded-xl overflow-hidden">'+
         '<div class="bg-slate-100 px-3 py-2 font-semibold text-slate-700 flex items-center justify-between">'+
           '<span>'+esc(day.label)+'</span>'+(day.activity?'':'<span class="text-[10px] text-slate-400 italic">tanpa kegiatan</span>')+
         '</div>';
      if(day.activity){
        h+='<div class="p-2 space-y-2">';
        (day.acts||[]).forEach(function(a,ai){
          h+='<div class="bg-slate-50 border rounded-lg p-2 space-y-2">'+
             '<div class="flex items-center justify-between"><span class="font-semibold text-slate-600">Kegiatan '+(ai+1)+'</span>'+
               '<button data-act="delAct" data-d="'+di+'" data-a="'+ai+'" class="text-red-500 text-[11px] font-bold">🗑️ hapus</button></div>'+
             '<div class="grid grid-cols-2 gap-2">'+
               '<div><label class="block mb-0.5">Nama kegiatan</label><input data-scope="act" data-d="'+di+'" data-a="'+ai+'" data-f="name" value="'+esc(a.name)+'" class="w-full p-1.5 border rounded"></div>'+
               '<div><label class="block mb-0.5">Jenis</label><select data-scope="act" data-d="'+di+'" data-a="'+ai+'" data-f="jenis" class="w-full p-1.5 border rounded bg-white"><option value="FGD"'+(a.jenis==="FGD"?" selected":"")+'>FGD / Rapat</option><option value="KUNJUNGAN"'+(a.jenis==="KUNJUNGAN"?" selected":"")+'>Kunjungan</option></select></div>'+
             '</div>'+
             '<div class="grid grid-cols-2 gap-2">'+
               '<div><label class="block mb-0.5">Instansi tujuan</label><input data-scope="act" data-d="'+di+'" data-a="'+ai+'" data-f="instansi" value="'+esc(a.instansi)+'" class="w-full p-1.5 border rounded" placeholder="Pemda / K-L / Pelaku usaha"></div>'+
               '<div><label class="block mb-0.5">PIC urus tempat</label><select data-scope="act" data-d="'+di+'" data-a="'+ai+'" data-f="picLokasi" class="w-full p-1.5 border rounded bg-white">'+userOptions(a.picLokasi)+'</select></div>'+
             '</div>'+
             renderInvites(a.invites,di,ai)+
             '<div class="flex gap-1.5">'+
               '<button data-act="addInvite" data-d="'+di+'" data-a="'+ai+'" class="flex-1 border border-dashed border-blue-300 text-blue-600 rounded py-1 text-[11px] font-semibold hover:bg-blue-50">+ Tambah Undangan</button>'+
               '<button data-act="xlsUp" data-d="'+di+'" data-a="'+ai+'" class="border border-dashed border-emerald-400 text-emerald-700 rounded px-2 py-1 text-[11px] font-semibold hover:bg-emerald-50" title="Impor daftar undangan dari Excel">⬆️ Excel</button>'+
               '<button data-act="xlsTpl" class="border border-dashed border-slate-300 text-slate-600 rounded px-2 py-1 text-[11px] font-semibold hover:bg-slate-50" title="Unduh template Excel">⬇️ Template</button>'+
             '</div>'+
           '</div>';
        });
        h+='<button data-act="addAct" data-d="'+di+'" class="w-full border border-dashed border-emerald-300 text-emerald-700 rounded py-1.5 text-[11px] font-semibold hover:bg-emerald-50">+ Tambah Kegiatan</button>'+
           '</div>';
      }
      h+='</div>';
    });
    h+='</div>';

    el.innerHTML=h;
  };

  function renderInvites(invites,di,ai){
    invites=invites||[];
    if(invites.length===0) return '<div class="text-[11px] text-slate-400 italic px-1">Belum ada undangan.</div>';
    return '<div class="space-y-1.5">'+invites.map(function(iv,ii){
      var pem = iv.instType==="PEM";
      return '<div class="bg-white border rounded-lg p-2 space-y-1.5">'+
        '<div class="flex items-center justify-between"><span class="font-semibold text-slate-500 text-[11px]">Undangan '+(ii+1)+'</span>'+
          '<button data-act="delInvite" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" class="text-red-500 text-[11px] font-bold">✕</button></div>'+
        '<div class="grid grid-cols-2 gap-2">'+
          '<div><label class="block mb-0.5">Jenis instansi</label><select data-scope="inv" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" data-f="instType" class="w-full p-1.5 border rounded bg-white">'+
            '<option value="PEM"'+(iv.instType==="PEM"?" selected":"")+'>Pemerintah</option>'+
            '<option value="AKAD"'+(iv.instType==="AKAD"?" selected":"")+'>Akademisi</option>'+
            '<option value="USAHA"'+(iv.instType==="USAHA"?" selected":"")+'>Pelaku Usaha / Asosiasi</option></select></div>'+
          '<div><label class="block mb-0.5">Status</label><select data-scope="inv" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" data-f="role" class="w-full p-1.5 border rounded bg-white">'+
            '<option value="PESERTA"'+(iv.role==="PESERTA"?" selected":"")+'>Peserta</option>'+
            '<option value="NARSUM"'+(iv.role==="NARSUM"?" selected":"")+'>Narasumber</option></select></div>'+
        '</div>'+
        '<div><label class="block mb-0.5">Nama Instansi <span class="text-slate-400">(opsional)</span></label><input data-scope="inv" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" data-f="instansiName" value="'+esc(iv.instansiName||"")+'" class="w-full p-1.5 border rounded" placeholder="mis. Pemprov Maluku / Universitas X"></div>'+
        (pem? '<div class="grid grid-cols-2 gap-2"><div><label class="block mb-0.5">Unit Es.1 <span class="text-slate-400">(opsional)</span></label><input data-scope="inv" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" data-f="es1" value="'+esc(iv.es1)+'" class="w-full p-1.5 border rounded"></div><div><label class="block mb-0.5">Unit Es.2 <span class="text-slate-400">(opsional)</span></label><input data-scope="inv" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" data-f="es2" value="'+esc(iv.es2)+'" class="w-full p-1.5 border rounded"></div></div>':"")+
        '<div class="grid grid-cols-2 gap-2">'+
          '<div><label class="block mb-0.5">Nama <span class="text-slate-400">(opsional)</span></label><input data-scope="inv" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" data-f="nama" value="'+esc(iv.nama)+'" class="w-full p-1.5 border rounded"></div>'+
          '<div><label class="block mb-0.5">Jabatan <span class="text-slate-400">(opsional)</span></label><input data-scope="inv" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" data-f="jabatan" value="'+esc(iv.jabatan)+'" class="w-full p-1.5 border rounded"></div>'+
        '</div>'+
        '<div class="grid grid-cols-2 gap-2">'+
          '<div><label class="block mb-0.5">PIC undangan</label><select data-scope="inv" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" data-f="picId" class="w-full p-1.5 border rounded bg-white">'+invitePicOptions(iv.picId)+'</select></div>'+
          (iv.picId==="SEKRE"
             ? '<div><label class="block mb-0.5 text-indigo-700 font-semibold">PIC ke Sekretariat</label><select data-scope="inv" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" data-f="secretariatPicId" class="w-full p-1.5 border border-indigo-300 rounded bg-indigo-50">'+userOptions(iv.secretariatPicId)+'</select></div>'
             : '<div class="text-[10px] text-slate-400 self-end pb-1.5 italic">Ditangani langsung oleh PIC</div>')+
        '</div>'+
      '</div>';
    }).join("")+'</div>';
  }

  function catBtn(val,label){
    var on=draft.category===val;
    return '<button data-act="cat" data-v="'+val+'" class="flex-1 py-2 rounded-lg text-[11px] font-bold border '+(on?"bg-blue-600 text-white border-blue-600":"bg-white text-slate-600 border-slate-300 hover:bg-slate-50")+'">'+label+'</button>';
  }
  function durBtn(val,label){
    var on=draft.dayMode===val;
    return '<button data-act="dur" data-v="'+val+'" class="flex-1 py-1.5 rounded-lg text-[11px] font-semibold border '+(on?"bg-slate-700 text-white border-slate-700":"bg-white text-slate-600 border-slate-300")+'">'+label+'</button>';
  }

  /* ---------- builder events ---------- */
  function getActive(ds){
    var di=+ds.d, ai=+ds.a, ii=+ds.i;
    if(ds.scope==="root") return {obj:draft,key:ds.f};
    if(ds.scope==="act") return {obj:draft.days[di].acts[ai],key:ds.f};
    if(ds.scope==="inv") return {obj:draft.days[di].acts[ai].invites[ii],key:ds.f};
    return null;
  }
  function onBuilderInput(ev){
    var t=ev.target, ds=t.dataset; if(!ds.scope) return;
    var ref=getActive(ds); if(!ref) return;
    ref.obj[ref.key]= t.type==="number" ? t.value : t.value;
  }
  var RERENDER_ROOT={dayMode:1,firstDayMode:1,lastDayMode:1,startDate:1,endDate:1};
  function onBuilderChange(ev){
    var t=ev.target, ds=t.dataset; if(!ds.scope) return;
    var ref=getActive(ds); if(!ref) return;
    ref.obj[ref.key]=t.value;
    if(ds.scope==="root" && (RERENDER_ROOT[ds.f] || ds.f==="dayCount")){ regenDays(); window.renderEventBuilder(); }
    else if(ds.scope==="inv" && (ds.f==="instType" || ds.f==="picId")){ window.renderEventBuilder(); }
  }
  function onBuilderClick(ev){
    var btn=ev.target.closest("[data-act]"); if(!btn) return;
    var a=btn.dataset.act, di=+btn.dataset.d, ai=+btn.dataset.a, ii=+btn.dataset.i;
    if(a==="cat"){ draft.category=btn.dataset.v; regenDays(); window.renderEventBuilder(); return; }
    if(a==="dur"){ draft.dayMode=btn.dataset.v; regenDays(); window.renderEventBuilder(); return; }
    if(a==="addAct"){ draft.days[di].acts.push(blankAct()); window.renderEventBuilder(); return; }
    if(a==="delAct"){ draft.days[di].acts.splice(ai,1); window.renderEventBuilder(); return; }
    if(a==="addInvite"){ draft.days[di].acts[ai].invites.push(blankInvite()); window.renderEventBuilder(); return; }
    if(a==="delInvite"){ draft.days[di].acts[ai].invites.splice(ii,1); window.renderEventBuilder(); return; }
    if(a==="xlsUp"){ triggerExcelUpload(di,ai); return; }
    if(a==="xlsTpl"){ downloadInviteTemplate(); return; }
  }

  /* ---------- Excel import undangan (ephemeral: file dibuang) ---------- */
  var _xlsTarget={di:null,ai:null};
  function ensureFileInput(){
    var inp=document.getElementById("evtXlsInput");
    if(inp) return inp;
    inp=document.createElement("input");
    inp.type="file"; inp.id="evtXlsInput"; inp.accept=".xlsx,.xls,.csv"; inp.style.display="none";
    inp.addEventListener("change", onExcelChosen);
    document.body.appendChild(inp);
    return inp;
  }
  function triggerExcelUpload(di,ai){
    if(typeof XLSX==="undefined"){ alert("Pustaka pembaca Excel (SheetJS) belum dimuat. Tambahkan 1 baris <script> SheetJS di index.html (lihat catatan)."); return; }
    _xlsTarget={di:di,ai:ai};
    var inp=ensureFileInput(); inp.value=""; inp.click();
  }
  function normInstType(v){
    var s=(""+(v||"")).toLowerCase();
    if(s.indexOf("akadem")>-1 || s==="akad") return "AKAD";
    if(s.indexOf("usaha")>-1 || s.indexOf("asosiasi")>-1 || s.indexOf("swasta")>-1 || s.indexOf("bumn")>-1) return "USAHA";
    return "PEM";
  }
  function normRole(v){
    var s=(""+(v||"")).toLowerCase();
    return (s.indexOf("nars")>-1 || s.indexOf("narasumber")>-1 || s==="ns") ? "NARSUM" : "PESERTA";
  }
  function pick(row,keys){
    // cocokkan per-prioritas kata kunci (bukan per-urutan kolom),
    // agar "Nama Instansi" tidak keliru tertangkap oleh "Jenis Instansi".
    var norm={}; for(var k in row){ if(Object.prototype.hasOwnProperty.call(row,k)) norm[(""+k).toLowerCase().replace(/\s+/g," ").trim()]=row[k]; }
    for(var i=0;i<keys.length;i++){
      var want=keys[i];
      // 1) kecocokan persis
      if(Object.prototype.hasOwnProperty.call(norm,want)) return norm[want];
      // 2) kecocokan substring
      for(var nk in norm){ if(Object.prototype.hasOwnProperty.call(norm,nk) && nk.indexOf(want)>-1) return norm[nk]; }
    }
    return "";
  }
  function onExcelChosen(ev){
    var file=ev.target.files && ev.target.files[0];
    if(!file){ return; }
    var reader=new FileReader();
    reader.onload=function(e){
      try{
        var data=new Uint8Array(e.target.result);
        var wb=XLSX.read(data,{type:"array"});
        var ws=wb.Sheets[wb.SheetNames[0]];
        var rows=XLSX.utils.sheet_to_json(ws,{defval:""});
        var tgt=draft.days[_xlsTarget.di].acts[_xlsTarget.ai];
        var added=0, unmatched=[];
        rows.forEach(function(r){
          var jenis=pick(r,["jenis instansi","jenis"]);
          var nama=pick(r,["nama instansi","nama"]);
          var es1=pick(r,["unit kerja es 1","unit es 1","eselon 1","es 1","es1"]);
          var es2=pick(r,["unit kerja es 2","unit es 2","eselon 2","es 2","es2"]);
          var status=pick(r,["status","narsum","peserta"]);
          var picRaw=pick(r,["pic ke sekretariat","pic undangan","pic"]); // "pic" generik terakhir
          var picSekRaw=pick(r,["pic ke sekretariat","pic sekretariat","pic sekre","penghubung"]);
          // pisahkan: kolom PIC utama vs PIC ke Sekretariat
          var picMain=pick(r,["pic undangan","pic"]);
          if(!(""+jenis).trim() && !(""+nama).trim() && !(""+es1).trim() && !(""+es2).trim() && !(""+picMain).trim()) return; // skip baris kosong
          var iv=blankInvite();
          iv.instType=normInstType(jenis);
          iv.instansiName=(""+nama).trim();
          iv.es1=(""+es1).trim(); iv.es2=(""+es2).trim();
          iv.role=normRole(status);
          // PIC utama
          var pm=(""+picMain).toLowerCase();
          if(pm.indexOf("sekre")>-1 || pm.indexOf("via sekre")>-1){
            iv.picId="SEKRE";
            var sid=userByName(picSekRaw);
            iv.secretariatPicId=sid;
            if((""+picSekRaw).trim() && !sid) unmatched.push((nama||"(undangan)")+" → PIC ke Sekretariat \""+picSekRaw+"\"");
          } else if((""+picMain).trim()){
            var uid=userByName(picMain);
            iv.picId=uid;
            if(!uid) unmatched.push((nama||"(undangan)")+" → PIC \""+picMain+"\"");
          }
          tgt.invites.push(iv); added++;
        });
        window.renderEventBuilder();
        var msg=added+" undangan berhasil diimpor dari Excel. (File tidak disimpan — hanya datanya.)";
        if(unmatched.length) msg+="\n\n⚠️ "+unmatched.length+" PIC belum terpetakan (nama tak cocok dengan anggota tim), silakan isi manual:\n- "+unmatched.slice(0,8).join("\n- ")+(unmatched.length>8?("\n…dan "+(unmatched.length-8)+" lagi"):"");
        alert(msg);
      }catch(err){
        console.error(err); alert("Gagal membaca Excel: "+(err.message||err));
      }finally{
        // buang file dari memori input
        ev.target.value="";
      }
    };
    reader.readAsArrayBuffer(file);
    // Firefox: reset agar file yang sama bisa dipilih lagi
  }
  function downloadInviteTemplate(){
    if(typeof XLSX==="undefined"){ alert("Pustaka Excel (SheetJS) belum dimuat."); return; }
    var valid=teamUsers().map(function(u){return u.name;}).join(", ");
    var aoa=[
      ["Jenis Instansi","Nama Instansi","Unit Kerja Es 1","Unit Kerja Es 2","Status","PIC","PIC ke Sekretariat"],
      ["Pemerintah","Kementerian Kelautan dan Perikanan","Ditjen PDSPKP","Dit. Pengolahan","Peserta",(teamUsers()[1]||teamUsers()[0]||{name:"Mikhael"}).name,""],
      ["Pemerintah","Kementerian Kelautan dan Perikanan","Ditjen Perikanan Budidaya","","Narasumber","Via Sekretariat",(teamUsers()[2]||teamUsers()[0]||{name:"Emir"}).name],
      ["Akademisi","Institut Pertanian Bogor","PKSPL","","Narasumber",(teamUsers()[0]||{name:"Indra"}).name,""],
      ["Pelaku Usaha","PT Perikanan Nusantara","","","Peserta","Via Sekretariat",(teamUsers()[1]||{name:"Mikhael"}).name],
      [],
      ["Catatan:","Kolom PIC = nama anggota tim ATAU tulis \"Via Sekretariat\".","PIC ke Sekretariat diisi HANYA bila PIC = Via Sekretariat.","","","",""],
      ["Nama PIC valid:",valid,"","","","",""]
    ];
    var ws=XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"]=[{wch:16},{wch:34},{wch:24},{wch:20},{wch:12},{wch:16},{wch:18}];
    var wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,ws,"Undangan");
    XLSX.writeFile(wb,"Template_Undangan_Event.xlsx");
  }

  window.openEventManage=function(taskId){
    var t=task(taskId); if(!t) return;
    if(!canManage(t)){ alert("Hanya Leader task atau Admin yang dapat mengatur rincian event."); return; }
    draftTaskId=taskId; initDraft(t);
    document.getElementById("evtManageTaskId").value=taskId;
    document.getElementById("evtManageHeader").innerHTML="🗓️ Kelola Event — <span class='text-slate-500 font-normal'>"+esc(t.title)+"</span>";
    window.renderEventBuilder();
    window.openModal("eventManageModal");
  };

  window.saveEventStructure=function(){
    var t=task(draftTaskId); if(!t) return;
    if(!draft.category){ alert("Pilih jenis event dulu (Perjalanan Dinas / Rapat)."); return; }
    if(draft.category==="PERDIN" && !draft.prov){ alert("Provinsi tujuan wajib diisi untuk Perjalanan Dinas."); return; }
    regenDays();
    t.eventCategory=draft.category;
    t.eventName=(draft.eventName||"").trim()||t.title;
    var prev=t.event||{};
    t.event=Object.assign({}, prev, {
      category:draft.category, prov:draft.prov, kota:draft.kota,
      dayMode:draft.dayMode, dayCount:draft.dayCount, startDate:draft.startDate, endDate:draft.endDate,
      firstDayMode:draft.firstDayMode, lastDayMode:draft.lastDayMode,
      days:draft.days
    });
    // init checklist containers bila belum ada
    if(!t.event.transport) t.event.transport={mode:"",picId:"",ticketLink:"",done:false};
    if(!t.event.lodging) t.event.lodging={status:"BELUM",picId:""};
    if(!t.event.room) t.event.room={status:"BELUM",picId:""};
    if(!t.event.konsumsi) t.event.konsumsi={status:"BELUM",picId:""};
    if(!t.event.souvenir) t.event.souvenir={ada:false,status:"BELUM",picId:""};
    if(!t.event.ndUndangan) t.event.ndUndangan=blankND();
    if(!t.event.ndNarasumber) t.event.ndNarasumber=blankND();
    window.saveData();
    window.closeModal("eventManageModal");
    if(window.renderAll) window.renderAll(); else if(window.renderTasks) window.renderTasks();
  };

  /* ================= CHECKLIST ================= */
  window.openEventChecklist=function(taskId){
    var t=task(taskId); if(!t) return;
    if(!t.event || !t.eventCategory){ alert("Rincian event belum diisi. Klik \"Kelola Event\" dulu."); return; }
    document.getElementById("evtCkTaskId").value=taskId;
    document.getElementById("evtCkHeader").innerHTML="📋 Persiapan — <span class='text-slate-500 font-normal'>"+esc(t.eventName||t.title)+"</span>";
    window.renderEventChecklist(t);
    window.openModal("eventChecklistModal");
  };

  function statusPill(v){ return v==="SUDAH"
    ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">Sudah</span>'
    : '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold">Belum</span>'; }

  function ckBox(scope,f,checked,label,di,ai,ii){
    return '<label class="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" data-ck="'+scope+'" data-f="'+f+'"'+(di!=null?' data-d="'+di+'"':'')+(ai!=null?' data-a="'+ai+'"':'')+(ii!=null?' data-i="'+ii+'"':'')+(checked?" checked":"")+' class="w-3.5 h-3.5 rounded border-slate-300 text-blue-600"> '+label+'</label>';
  }

  window.renderEventChecklist=function(t){
    var el=document.getElementById("evtChecklist"); if(!el) return;
    var e=t.event, cat=t.eventCategory, h="";

    h+=buildProgressHTML(t,false);

    h+='<div class="bg-slate-50 border rounded-xl p-2.5 flex items-center justify-between">'+
       '<div><div class="font-bold text-slate-700">'+catLabel(cat)+'</div>'+
       '<div class="text-[11px] text-slate-500">'+(cat==="PERDIN"?("Tujuan: "+esc(e.prov||"-")+(e.kota?(", "+esc(e.kota)):"")):"Rapat / Diskusi (1 hari)")+'</div></div>'+
       '<div class="text-[10px] text-slate-400">PIC dapat mencentang bagiannya</div></div>';

    if(cat==="PERDIN"){
      // transport (satu set rombongan)
      var tr=e.transport||{};
      var canTr=canEditItem(tr.picId,t);
      h+='<div class="border rounded-xl p-3 space-y-2"><div class="font-bold text-slate-700">🚄 Transportasi</div>'+
        '<div class="grid grid-cols-2 gap-2">'+
          '<div><label class="block mb-0.5">Moda</label><select '+dis(canTr)+' data-ck="transport" data-f="mode" class="w-full p-1.5 border rounded bg-white">'+
            ["","PESAWAT","KERETA","BUS","PRIBADI","NONE"].map(function(m){var lbl={"":"— pilih —",PESAWAT:"Tiket Pesawat",KERETA:"Tiket Kereta",BUS:"Tiket Bus",PRIBADI:"Kendaraan Pribadi",NONE:"Tidak perlu"}[m];return '<option value="'+m+'"'+(tr.mode===m?" selected":"")+'>'+lbl+'</option>';}).join("")+'</select></div>'+
          '<div><label class="block mb-0.5">PIC</label><select '+dis(canManage(t))+' data-ck="transport" data-f="picId" class="w-full p-1.5 border rounded bg-white">'+userOptions(tr.picId)+'</select></div>'+
        '</div>'+
        ((tr.mode && tr.mode!=="NONE") ? (
          '<div><label class="block mb-0.5">Link unduh tiket <span class="text-slate-400">(opsional)</span></label><input '+dis(canTr)+' data-ck="transport" data-f="ticketLink" value="'+esc(tr.ticketLink)+'" class="w-full p-1.5 border rounded" placeholder="https://..."></div>'+
          (tr.ticketLink?('<a href="'+esc(tr.ticketLink)+'" target="_blank" class="text-blue-600 font-semibold text-[11px] hover:underline">⬇️ Buka tiket ↗</a>'):'')+
          '<div class="pt-1">'+ckBox("transport","done",tr.done,"Tiket sudah diperoleh / beres")+'</div>'
        ):"")+
        '</div>';
      // penginapan
      var lo=e.lodging||{}; var canLo=canEditItem(lo.picId,t);
      h+='<div class="border rounded-xl p-3 space-y-2"><div class="font-bold text-slate-700 flex items-center gap-2">🏨 Penginapan '+statusPill(lo.status)+'</div>'+
        '<div class="grid grid-cols-2 gap-2">'+
          '<div><label class="block mb-0.5">Status</label><select '+dis(canLo)+' data-ck="lodging" data-f="status" class="w-full p-1.5 border rounded bg-white"><option value="BELUM"'+(lo.status==="BELUM"?" selected":"")+'>Belum diurus</option><option value="SUDAH"'+(lo.status==="SUDAH"?" selected":"")+'>Sudah bisa diurus</option></select></div>'+
          '<div><label class="block mb-0.5">PIC</label><select '+dis(canManage(t))+' data-ck="lodging" data-f="picId" class="w-full p-1.5 border rounded bg-white">'+userOptions(lo.picId)+'</select></div>'+
        '</div></div>';
    } else { // RAPAT
      var rm=e.room||{}, ks=e.konsumsi||{}, sv=e.souvenir||{};
      h+='<div class="border rounded-xl p-3 space-y-2"><div class="font-bold text-slate-700 flex items-center gap-2">🚪 Ruangan '+statusPill(rm.status)+'</div>'+
        twoCol(dis(canEditItem(rm.picId,t)),"room","status",rm.status,["BELUM","Belum dipesan","SUDAH","Sudah dipesan"],dis(canManage(t)),rm.picId)+'</div>';
      h+='<div class="border rounded-xl p-3 space-y-2"><div class="font-bold text-slate-700 flex items-center gap-2">🍱 Konsumsi '+statusPill(ks.status)+'</div>'+
        twoCol(dis(canEditItem(ks.picId,t)),"konsumsi","status",ks.status,["BELUM","Belum diurus","SUDAH","Sudah diurus"],dis(canManage(t)),ks.picId)+'</div>';
      h+='<div class="border rounded-xl p-3 space-y-2"><div class="font-bold text-slate-700">🎁 Suvenir</div>'+
        '<div class="flex items-center gap-3">'+ckBox("souvenir","ada",sv.ada,"Ada suvenir")+'</div>'+
        (sv.ada? ('<div class="grid grid-cols-2 gap-2 pt-1"><div><label class="block mb-0.5">Status '+statusPill(sv.status)+'</label><select '+dis(canEditItem(sv.picId,t))+' data-ck="souvenir" data-f="status" class="w-full p-1.5 border rounded bg-white"><option value="BELUM"'+(sv.status==="BELUM"?" selected":"")+'>Belum siap</option><option value="SUDAH"'+(sv.status==="SUDAH"?" selected":"")+'>Sudah siap</option></select></div><div><label class="block mb-0.5">PIC</label><select '+dis(canManage(t))+' data-ck="souvenir" data-f="picId" class="w-full p-1.5 border rounded bg-white">'+userOptions(sv.picId)+'</select></div></div>'):"")+
        '</div>'+
        (sv.ada? renderNDBlock(t, sv.nd, "📄 ND Pengadaan Suvenir (+ KAK)", "souvenir", "nd") : "");
    }

    // === Nota Dinas: Undangan & Narasumber (approval koordinator) ===
    h+='<div class="font-bold text-slate-700 pt-1">📄 Nota Dinas</div>';
    h+=renderNDBlock(t, e.ndUndangan, "📨 ND Undangan Peserta (+ KAK)", "ndUndangan", "");
    h+=renderNDBlock(t, e.ndNarasumber, "🎙️ ND Narasumber (+ KAK)", "ndNarasumber", "");

    // kegiatan: undangan (reuse) + konfirmasi
    h+='<div class="font-bold text-slate-700 pt-1">🗣️ Kegiatan — Konfirmasi Undangan</div>';
    var any=false;
    (e.days||[]).forEach(function(day,di){
      if(!day.activity) return;
      (day.acts||[]).forEach(function(a,ai){
        if(!a.invites||!a.invites.length) return;
        any=true;
        h+='<div class="border rounded-xl overflow-hidden"><div class="bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-600">'+esc(day.label)+' • '+esc(a.name||("Kegiatan "+(ai+1)))+(a.instansi?(" — "+esc(a.instansi)):"")+'</div><div class="p-2 space-y-2">';
        a.invites.forEach(function(iv,ii){
          h+=renderInviteChecklist(t,iv,di,ai,ii);
        });
        h+='</div></div>';
      });
    });
    if(!any) h+='<div class="text-[11px] text-slate-400 italic">Belum ada undangan pada rincian kegiatan.</div>';

    el.innerHTML=h;
  };

  function renderInviteChecklist(t,iv,di,ai,ii){
    var can=canEditItem(inviteOwner(iv),t);
    var nm=iv.nama||iv.instansiName||("("+({PEM:"Pemerintah",AKAD:"Akademisi",USAHA:"Pelaku Usaha"}[iv.instType]||"Undangan")+")");
    var unitLine=[iv.instansiName,iv.es1,iv.es2].filter(Boolean).join(" • ");
    var picLine = iv.picId==="SEKRE"
       ? '🏛️ Via Sekretariat · penghubung: '+esc(userName(iv.secretariatPicId)||"-")
       : 'PIC: '+esc(userName(iv.picId)||"-");
    var roleBadge=iv.role==="NARSUM"
      ? '<span class="px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 text-[9px] font-bold">NARASUMBER</span>'
      : '<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold">PESERTA</span>';
    var confirmOpts = iv.role==="NARSUM"
      ? ["","Konfirmasi hadir & bersedia jadi narsum","Konfirmasi hadir namun belum bersedia","Belum dibalas","Tidak dibalas"]
      : ["","Konfirmasi bersedia","Konfirmasi tidak bersedia","Belum dibalas","Tidak dibalas"];
    var h='<div class="bg-white border rounded-lg p-2 space-y-1.5">'+
      '<div class="flex items-center justify-between gap-2"><span class="font-semibold text-slate-700 text-[11px]">'+esc(nm)+'</span>'+roleBadge+'</div>'+
      (unitLine?('<div class="text-[10px] text-slate-500">'+esc(unitLine)+'</div>'):"")+
      '<div class="text-[10px] '+(iv.picId==="SEKRE"?"text-indigo-600 font-semibold":"text-slate-400")+'">'+picLine+'</div>'+
      '<div>'+ckBox("inv","hasContact",iv.hasContact,"Punya kontak",di,ai,ii)+'</div>';
    if(iv.hasContact){
      h+='<div class="pl-4 space-y-1">'+
        '<div class="flex flex-wrap gap-3">'+ckBox("inv","cWa",iv.cWa,"WA",di,ai,ii)+ckBox("inv","cTelp",iv.cTelp,"Telp",di,ai,ii)+ckBox("inv","cEmail",iv.cEmail,"Email",di,ai,ii)+'</div>'+
        (iv.cWa?'<input '+dis(can)+' data-ck="inv" data-f="wa" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" value="'+esc(iv.wa)+'" class="w-full p-1 border rounded text-[11px]" placeholder="No. WhatsApp">':"")+
        (iv.cTelp?'<input '+dis(can)+' data-ck="inv" data-f="telp" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" value="'+esc(iv.telp)+'" class="w-full p-1 border rounded text-[11px]" placeholder="No. Telepon">':"")+
        (iv.cEmail?'<input '+dis(can)+' data-ck="inv" data-f="email" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" value="'+esc(iv.email)+'" class="w-full p-1 border rounded text-[11px]" placeholder="Email">':"")+
        '</div>';
    }
    h+='<div>'+ckBox("inv","contacted",iv.contacted,"Sudah dihubungi",di,ai,ii)+'</div>';
    if(iv.contacted){
      h+='<div class="pl-4 space-y-1">'+
        '<select '+dis(can)+' data-ck="inv" data-f="confirm" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" class="w-full p-1.5 border rounded bg-white text-[11px]">'+
          confirmOpts.map(function(o){return '<option value="'+esc(o)+'"'+(iv.confirm===o?" selected":"")+'>'+(o||"— status konfirmasi —")+'</option>';}).join("")+'</select>';
      if(isHadir(iv.confirm)){
        h+='<select '+dis(can)+' data-ck="inv" data-f="mode" data-d="'+di+'" data-a="'+ai+'" data-i="'+ii+'" class="w-full p-1.5 border rounded bg-white text-[11px]">'+
          [["","— daring/luring? —"],["LURING","Luring (hadir fisik)"],["DARING","Daring (online)"],["BELUM","Belum pasti"]].map(function(o){return '<option value="'+o[0]+'"'+(iv.mode===o[0]?" selected":"")+'>'+o[1]+'</option>';}).join("")+'</select>';
        if(iv.mode==="DARING" || iv.mode==="BELUM"){
          h+='<div class="pt-0.5">'+ckBox("inv","zoomSent",iv.zoomSent,"Tautan Zoom sudah dikirim",di,ai,ii)+'</div>';
        }
      }
      h+='</div>';
    }
    h+='</div>';
    return h;
  }

  function twoCol(disStatus,scope,f,val,opts,disPic,picId){
    return '<div class="grid grid-cols-2 gap-2"><div><label class="block mb-0.5">Status</label><select '+disStatus+' data-ck="'+scope+'" data-f="'+f+'" class="w-full p-1.5 border rounded bg-white">'+
      '<option value="'+opts[0]+'"'+(val===opts[0]?" selected":"")+'>'+opts[1]+'</option>'+
      '<option value="'+opts[2]+'"'+(val===opts[2]?" selected":"")+'>'+opts[3]+'</option></select></div>'+
      '<div><label class="block mb-0.5">PIC</label><select '+disPic+' data-ck="'+scope+'" data-f="picId" class="w-full p-1.5 border rounded bg-white">'+userOptions(picId)+'</select></div></div>';
  }
  function dis(can){ return can?"":"disabled class=\"opacity-60\""; }

  /* ---------- checklist events (live save) ---------- */
  function ckTarget(ds,t){
    var e=t.event;
    if(ds.ck==="inv"){ return e.days[+ds.d].acts[+ds.a].invites[+ds.i]; }
    var base=e[ds.ck]; if(!base){ base=e[ds.ck]={}; }
    if(ds.sub){ if(!base[ds.sub]) base[ds.sub]=blankND(); return base[ds.sub]; }
    return base;
  }
  function onChecklistInput(ev){
    var t2=ev.target, ds=t2.dataset; if(!ds.ck) return;
    var t=task(document.getElementById("evtCkTaskId").value); if(!t) return;
    var o=ckTarget(ds,t); if(!o) return;
    o[ds.f]=t2.value;
    window.saveData();
  }
  var CK_RERENDER={mode:1,confirm:1,hasContact:1,contacted:1,cWa:1,cTelp:1,cEmail:1,ada:1};
  function onChecklistChange(ev){
    var t2=ev.target, ds=t2.dataset; if(!ds.ck) return;
    var t=task(document.getElementById("evtCkTaskId").value); if(!t) return;
    var o=ckTarget(ds,t); if(!o) return;
    if(t2.type==="checkbox") o[ds.f]=t2.checked; else o[ds.f]=t2.value;
    window.saveData();
    if(CK_RERENDER[ds.f]) window.renderEventChecklist(t);
  }

  /* ---------- Nota Dinas: block + approval ---------- */
  function ndStatusPill(st){
    var map={DRAFT:["Draft","bg-slate-100 text-slate-600"],PENDING:["Menunggu Approval","bg-amber-100 text-amber-700"],REVISI:["Perlu Revisi","bg-orange-100 text-orange-700"],APPROVED:["Disetujui","bg-emerald-100 text-emerald-700"]};
    var m=map[st||"DRAFT"]||map.DRAFT;
    return '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold '+m[1]+'">'+m[0]+'</span>';
  }
  function renderNDBlock(t,nd,title,ck,sub){
    nd=nd||blankND();
    var can=canEditItem(nd.picId,t);
    var pending=nd.status==="PENDING";
    var locked=pending||nd.status==="APPROVED"; // input dikunci saat menunggu/disetujui
    var editAttr=(can&&!locked)?"":"disabled class=\"opacity-60\"";
    var da=' data-ck="'+ck+'"'+(sub?(' data-sub="'+sub+'"'):'');
    var h='<div class="border rounded-xl p-3 space-y-2"><div class="font-bold text-slate-700 flex items-center gap-2 flex-wrap">'+title+' '+ndStatusPill(nd.status)+'</div>'+
      '<div class="grid grid-cols-2 gap-2">'+
        '<div><label class="block mb-0.5">Link Nota Dinas</label><input '+editAttr+da+' data-f="ndLink" value="'+esc(nd.ndLink)+'" class="w-full p-1.5 border rounded" placeholder="https://..."></div>'+
        '<div><label class="block mb-0.5">Link KAK</label><input '+editAttr+da+' data-f="kakLink" value="'+esc(nd.kakLink)+'" class="w-full p-1.5 border rounded" placeholder="https://..."></div>'+
      '</div>'+
      '<div class="grid grid-cols-2 gap-2">'+
        '<div><label class="block mb-0.5">PIC</label><select '+dis(canManage(t))+da+' data-f="picId" class="w-full p-1.5 border rounded bg-white">'+userOptions(nd.picId)+'</select></div>'+
        '<div class="flex items-end gap-2 flex-wrap text-[11px]">'+
          (nd.ndLink?('<a href="'+esc(nd.ndLink)+'" target="_blank" class="text-blue-600 font-semibold hover:underline">ND ↗</a>'):'')+
          (nd.kakLink?('<a href="'+esc(nd.kakLink)+'" target="_blank" class="text-blue-600 font-semibold hover:underline">KAK ↗</a>'):'')+
        '</div>'+
      '</div>'+
      '<div class="pt-0.5">'+ckBoxND(ck,sub,"done",nd.done,"Dokumen (ND & KAK) sudah disusun",!can||locked)+'</div>';

    // approval area
    if(nd.status==="PENDING"){
      h+='<div class="bg-amber-50 border border-amber-200 rounded-lg p-2 text-[11px] space-y-1.5">'+
         '<div class="text-amber-800 font-semibold">⏳ Menunggu persetujuan koordinator</div>'+
         '<div class="text-slate-500">Diajukan oleh '+esc(userName(nd.reqBy)||"-")+(nd.reqAt?(" • "+esc(nd.reqAt)):"")+'</div>'+
         (isKoor()
            ? '<div class="flex gap-2 pt-1"><button onclick="window.ndDecide(\''+t.id+'\',\''+ck+'\',\''+(sub||"")+'\',\'approve\')" class="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 rounded-lg">✓ Setujui</button><button onclick="window.ndDecide(\''+t.id+'\',\''+ck+'\',\''+(sub||"")+'\',\'revisi\')" class="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold py-1.5 rounded-lg">↩️ Minta Revisi</button></div>'
            : '<div class="text-slate-400 italic">Hanya koordinator yang dapat menyetujui.</div>')+
         '</div>';
    } else if(nd.status==="APPROVED"){
      h+='<div class="bg-emerald-50 border border-emerald-200 rounded-lg p-2 text-[11px] text-emerald-800">✓ Disetujui oleh '+esc(userName(nd.appBy)||"Koordinator")+(nd.appAt?(" • "+esc(nd.appAt)):"")+'</div>';
      // === ND JADI (sudah di-sign Direktur) — hanya setelah disetujui ===
      h+='<div class="bg-slate-50 border border-slate-300 rounded-lg p-2 space-y-1.5 mt-1">'+
         '<div class="font-bold text-slate-700 flex items-center gap-2">✍️ ND Jadi (sudah ditandatangani Direktur)</div>'+
         '<input '+((can)?"":"disabled class=\"opacity-60\"")+da+' data-f="ndJadiLink" value="'+esc(nd.ndJadiLink)+'" class="w-full p-1.5 border rounded" placeholder="https://... (link ND final)">'+
         (nd.ndJadiLink?('<a href="'+esc(nd.ndJadiLink)+'" target="_blank" class="text-emerald-700 font-semibold text-[11px] hover:underline">📄 Buka ND Jadi ↗</a>'):'')+
         '<div>'+ckBoxND(ck,sub,"ndJadiDone",nd.ndJadiDone,"ND final sudah diterima & diarsipkan",!can)+'</div>'+
         '</div>';
    } else {
      if(nd.status==="REVISI"){
        h+='<div class="bg-orange-50 border border-orange-200 rounded-lg p-2 text-[11px] text-orange-700">↩️ Diminta revisi'+(nd.appBy?(" oleh "+esc(userName(nd.appBy))):"")+(nd.note?(' — "'+esc(nd.note)+'"'):"")+'. Perbaiki lalu ajukan ulang.</div>';
      }
      if(can){
        h+='<button onclick="window.ndRequest(\''+t.id+'\',\''+ck+'\',\''+(sub||"")+'\')" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-1.5 rounded-lg text-[11px]">📨 Minta Approval Koordinator</button>';
      }
    }
    h+='</div>';
    return h;
  }
  function ckBoxND(ck,sub,f,checked,label,disabled){
    return '<label class="flex items-center gap-1.5 '+(disabled?"opacity-60":"cursor-pointer")+'"><input type="checkbox" '+(disabled?"disabled ":"")+'data-ck="'+ck+'"'+(sub?(' data-sub="'+sub+'"'):'')+' data-f="'+f+'"'+(checked?" checked":"")+' class="w-3.5 h-3.5 rounded border-slate-300 text-blue-600"> '+label+'</label>';
  }
  function getND(t,ck,sub){ var e=t.event; var base=e[ck]; if(!base){base=e[ck]={};} if(sub){ if(!base[sub])base[sub]=blankND(); return base[sub]; } return base; }

  window.ndRequest=function(taskId,ck,sub){
    var t=task(taskId); if(!t) return; var nd=getND(t,ck,sub||"");
    if(!canEditItem(nd.picId,t)){ alert("Hanya PIC dokumen ini, Leader, atau Admin yang dapat mengajukan."); return; }
    if(!nd.ndLink){ if(!confirm("Link Nota Dinas masih kosong. Tetap ajukan approval?")) return; }
    nd.status="PENDING"; nd.reqBy=cu().id; nd.reqAt=new Date().toLocaleString("id-ID"); nd.note="";
    window.saveData(); window.renderEventChecklist(t);
  };
  window.ndDecide=function(taskId,ck,sub,decision){
    var t=task(taskId); if(!t) return;
    if(!isKoor()){ alert("Hanya koordinator (atau admin) yang dapat memberi keputusan."); return; }
    var nd=getND(t,ck,sub||"");
    if(decision==="approve"){ nd.status="APPROVED"; nd.appBy=cu().id; nd.appAt=new Date().toLocaleString("id-ID"); nd.done=true; nd.note=""; }
    else { var r=prompt("Catatan revisi (opsional):")||""; nd.status="REVISI"; nd.appBy=cu().id; nd.appAt=new Date().toLocaleString("id-ID"); nd.note=r.trim(); }
    window.saveData(); window.renderEventChecklist(t);
  };
  window.ndApprove=function(taskId,ck,sub,ok){ window.ndDecide(taskId,ck,sub,ok?"approve":"revisi"); }; // kompatibilitas

  /* ================= PROGRESS ================= */
  function allInvites(t){ var out=[]; ((t.event&&t.event.days)||[]).forEach(function(d){ if(!d.activity)return; (d.acts||[]).forEach(function(a){ (a.invites||[]).forEach(function(iv){ out.push(iv); }); }); }); return out; }
  function ndOk(nd){ return nd && nd.status==="APPROVED"; }
  function computeEventProgress(t){
    var e=t.event||{}, cat=t.eventCategory, pts=[];
    if(cat==="PERDIN"){
      var tr=e.transport||{}; pts.push({label:"Transportasi", ok: tr.mode==="NONE" || (!!tr.mode && !!tr.done)});
      var lo=e.lodging||{}; pts.push({label:"Penginapan", ok: lo.status==="SUDAH"});
    } else if(cat==="RAPAT"){
      pts.push({label:"Ruangan", ok:(e.room||{}).status==="SUDAH"});
      pts.push({label:"Konsumsi", ok:(e.konsumsi||{}).status==="SUDAH"});
      if((e.souvenir||{}).ada){ pts.push({label:"Suvenir", ok:(e.souvenir||{}).status==="SUDAH"}); pts.push({label:"ND Suvenir", ok:ndOk((e.souvenir||{}).nd)}); }
    }
    pts.push({label:"ND Undangan", ok:ndOk(e.ndUndangan)});
    var invs=allInvites(t);
    var narsum=invs.filter(function(i){return i.role==="NARSUM";});
    if(narsum.length) pts.push({label:"ND Narasumber", ok:ndOk(e.ndNarasumber)});

    var total=invs.length;
    var hadir=invs.filter(function(i){return isHadir(i.confirm);}).length;
    var belum=invs.filter(function(i){return !i.contacted || !i.confirm || i.confirm==="Belum dibalas";}).length;
    var nbers=narsum.filter(function(i){return (""+i.confirm).indexOf("bersedia jadi narsum")>-1;}).length;

    var okCount=pts.filter(function(p){return p.ok;}).length;
    var units=pts.length + (total>0?1:0);
    var done=okCount + (total>0? (hadir/total) : 0);
    var percent= units>0 ? Math.round(done/units*100) : 0;
    return {percent:percent, points:pts, undangan:{total:total,hadir:hadir,belum:belum,narsumTotal:narsum.length,narsumBersedia:nbers}};
  }
  function barColor(p){ return p>=80?"bg-emerald-500":(p>=50?"bg-blue-500":(p>=25?"bg-amber-500":"bg-rose-500")); }
  function chip(p){ return '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold '+(p.ok?"bg-emerald-100 text-emerald-700":"bg-amber-100 text-amber-700")+'">'+(p.ok?"✓ ":"⏳ ")+esc(p.label)+'</span>'; }
  function statChip(label,val,tone){ return '<div class="flex flex-col items-center px-2 py-1 rounded-lg '+(tone||"bg-slate-50")+'"><span class="font-bold text-sm leading-none">'+val+'</span><span class="text-[9px] text-slate-500 mt-0.5">'+label+'</span></div>'; }
  function buildProgressHTML(t, compact){
    var pr=computeEventProgress(t); var u=pr.undangan;
    var bar='<div class="flex items-center gap-2">'+
      '<div class="flex-1 h-2.5 rounded-full bg-slate-200 overflow-hidden"><div class="h-full '+barColor(pr.percent)+' rounded-full transition-all" style="width:'+pr.percent+'%"></div></div>'+
      '<span class="text-xs font-bold '+(pr.percent>=80?"text-emerald-600":(pr.percent>=50?"text-blue-600":"text-amber-600"))+'">'+pr.percent+'%</span></div>';
    if(compact){
      return '<div class="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">'+
        '<div class="flex items-center justify-between"><span class="text-[11px] font-bold text-slate-600">📊 Kesiapan Event</span>'+
          '<span class="text-[10px] text-slate-500">Undangan '+u.total+' · Hadir '+u.hadir+(u.narsumTotal?(' · Narsum '+u.narsumBersedia+'/'+u.narsumTotal):'')+'</span></div>'+
        bar+
        '<div class="flex flex-wrap gap-1">'+pr.points.map(chip).join("")+'</div>'+
      '</div>';
    }
    return '<div class="bg-gradient-to-br from-indigo-50 to-cyan-50 border border-indigo-200 rounded-xl p-3 space-y-2.5">'+
      '<div class="flex items-center justify-between"><span class="font-bold text-slate-700 text-xs">📊 Progres Kesiapan</span>'+
        '<span class="text-[11px] font-bold '+(pr.percent>=80?"text-emerald-600":"text-blue-600")+'">'+pr.percent+'% siap</span></div>'+
      bar+
      '<div class="grid grid-cols-4 gap-1.5 text-center">'+
        statChip("Undangan",u.total,"bg-white")+
        statChip("Hadir",u.hadir,"bg-emerald-50")+
        statChip("Belum",u.belum,"bg-amber-50")+
        statChip("Narsum",u.narsumBersedia+"/"+u.narsumTotal,"bg-purple-50")+
      '</div>'+
      '<div class="flex flex-wrap gap-1 pt-0.5">'+pr.points.map(chip).join("")+'</div>'+
    '</div>';
  }

  /* ================= CARD DECORATION ================= */
  function decorate(){
    var active=["IN_PROGRESS","REVISION","BACK_PROGRESS","REVIEW"];
    (window.tasks||[]).filter(isEvent).forEach(function(t){
      var chat=document.querySelector('#taskList button[onclick*="openChatModal(\''+t.id+'\')"]');
      if(!chat) return;
      var grp=chat.parentElement; if(!grp || grp.getAttribute("data-evt")) return;
      grp.setAttribute("data-evt","1");
      var ready=active.indexOf(t.status)>-1;
      var frag="";
      if(ready && canManage(t)){
        frag+='<button onclick="window.openEventManage(\''+t.id+'\')" class="bg-indigo-100 hover:bg-indigo-200 text-indigo-700 text-xs px-2 py-1 rounded-lg font-semibold">🗓️ Kelola Event</button>';
      }
      if(ready){
        frag+='<button onclick="window.openEventChecklist(\''+t.id+'\')" class="bg-amber-100 hover:bg-amber-200 text-amber-700 text-xs px-2 py-1 rounded-lg font-semibold">📋 Persiapan</button>';
      }
      if(frag){ chat.insertAdjacentHTML("afterend", frag); }
      // panel progres ringkas di kartu (di atas baris aksi)
      if(ready && t.eventCategory){
        var actions=chat.closest(".border-t");
        var card0=grp.closest(".bg-white.border");
        if(actions && card0 && !card0.querySelector("[data-evt-prog]")){
          var pdiv=document.createElement("div"); pdiv.setAttribute("data-evt-prog","1");
          pdiv.innerHTML=buildProgressHTML(t,true);
          actions.parentNode.insertBefore(pdiv.firstChild, actions);
        }
      }
      // badge kategori di judul
      if(t.eventCategory){
        var card=grp.closest(".bg-white.border");
        if(card){
          var h3=card.querySelector("h3");
          if(h3 && !h3.getAttribute("data-evt")){
            h3.setAttribute("data-evt","1");
            h3.insertAdjacentHTML("afterend",'<span class="px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 bg-indigo-100 text-indigo-700 border-indigo-200 ml-1">'+catLabel(t.eventCategory)+'</span>');
          }
        }
      }
    });
  }
  function wrapRender(){
    if(typeof window.renderTasks!=="function"){ setTimeout(wrapRender,150); return; }
    if(window.renderTasks.__evtWrapped) return;
    var orig=window.renderTasks;
    window.renderTasks=function(){ orig.apply(this,arguments); try{ decorate(); }catch(e){ console.warn("event decorate",e); } };
    window.renderTasks.__evtWrapped=true;
  }

  /* ================= INIT ================= */
  function init(){ injectModals(); ensureAllOptions(); wrapRender(); if(document.getElementById("taskList")&&window.tasks) try{decorate();}catch(e){} }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init);
  else init();
})();
