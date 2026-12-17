const B=require('../study-bonus.js');let n=0;const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b)){console.error('FAIL',m,a,b);process.exit(1)}n++};
const st=B.defaults(),R=()=>B.calc(st);
const one=it=>{st.items=[it];return R().total};
eq(one({sec:'journal',kind:0,cat:0,authors:1}),3,'前34%原著 3');
eq(one({sec:'journal',kind:1,cat:1,authors:1}),1.33,'中段文獻回顧 1.33');
eq(one({sec:'journal',kind:2,cat:5,authors:1}),0.33,'後段短評 0.33');
eq(one({sec:'journal',kind:0,cat:0,authors:2}),1.5,'共同作者除以人數');
eq(one({sec:'journal',kind:0,cat:0,authors:1,cites:5}),4,'引用 UROLOGICAL SCIENCE 每篇上限1分');
eq(one({sec:'journal',kind:0,cat:0,authors:1,cites:2}),3.6,'引用2篇 0.6');
eq(one({sec:'journal',kind:0,cat:0,dup:true}),0,'重複不計');
eq(one({sec:'intl',mode:0}),2,'AUA口頭 2');eq(one({sec:'intl',mode:1}),1.5,'AUA海報 1.5');eq(one({sec:'intl',mode:2}),2,'EAU海報 2');
eq(one({sec:'intl',mode:0,half:true}),1,'會議與期刊同篇折半');
// 簡章第十點的範例：其它國際 1.5 ＋ 國內 2.0 → 合計上限 3；AUA/EAU 8 不受限；總計 10
const M=(sec,mode,meet,year)=>({sec,mode,meet,year});
st.items=[M('intl',0),M('intl',1),M('intl',0),M('intl',1),M('intl',2),M('intl',2),
 M('other',0,'ISTUA','2016'),M('other',0,'ISTUA','2016'),M('other',0,'JUA','2017'),M('other',0,'JUA','2017'),M('other',0,'WCE','2017'),M('other',0,'WCE','2017'),
 M('local',0,'TUA年會','2016'),M('local',1,'TUA年會','2016'),M('local',2,'TUA年會','2016'),
 M('local',1,'TUA半年會','2017'),M('local',1,'TUA半年會','2017'),M('local',2,'TUA半年會','2017'),
 M('local',1,'TUA年會','2017'),M('local',1,'TUA年會','2017'),M('local',0,'外科年會','2018'),M('local',1,'外科年會','2018'),M('local',2,'外科年會','2018'),
 M('local',0,'TUA年會','2019'),M('local',3,'TUA年會','2019')];
let r=R();
eq(r.secs.other.capped+r.secs.local.capped,3,'其它國際＋國內合計 3');
eq(r.secs.intl.capped,11,'AUA/EAU 不受上限');
eq(r.total,10,'總上限 10');
st.items=[M('other',0,'X','2026'),M('other',1,'X','2026'),M('other',0,'Y','2026')];
eq(R().total,1,'同一次會議 0.5');
st.items=[M('local',0,'L','1'),M('local',3,'L','1')];eq(R().total,0.4,'國內同一次會議 0.4');
// 從研究論文、科會投稿狀況帶入（假資料）
eq(B.meetSec('AUA 2026','接受－口頭'),{sec:'intl',mode:0},'AUA 口頭');
eq(B.meetSec('AUA 2026','接受－壁報'),{sec:'intl',mode:1},'AUA 壁報');
eq(B.meetSec('EAU26','接受－壁報'),{sec:'intl',mode:2},'EAU 壁報');
eq(B.meetSec('EAU26','接受－口頭'),{sec:'intl',mode:3},'EAU 口頭');
eq(B.meetSec('TUA 半年會','接受－口頭'),{sec:'local',mode:0},'TUA 國內');
eq(B.meetSec('台灣泌尿科醫學會年會','接受－壁報'),{sec:'local',mode:1},'國內壁報');
eq(B.meetSec('SIU 2026','接受－口頭'),{sec:'other',mode:0},'其它國際');
{const papers=[{title:'Fake A study',who:'王小明',st:'發表',journal:'Urol Sci',cite:''},{title:'Fake B',who:'李大華',st:'發表'},{title:'Fake C',who:'王小明',st:'撰寫'},
  {title:'Fake D',who:'',by:'r3@example.com',st:'接受'},{title:'Fake E',who:'',by:'x@example.com',st:'接受'},{title:'Fake A Study!',who:'王小明',st:'接受'}];
 const subs=[{title:'Fake talk',who:'小明',conf:'AUA 2026',st:'接受－口頭'},{title:'Fake poster',who:'李大華',conf:'TUA 半年會',st:'接受－壁報'},
  {title:'Fake wait',who:'小明',conf:'EAU26',st:'已投稿'},{title:'Fake del',who:'小明',conf:'EAU26',st:'接受－壁報',del:1}];
 let F=B.fromShared({papers,subs,names:['王小明','小明'],email:'R3@example.com',items:[]});
 eq(F.papers.map(x=>x.title),['Fake A study','Fake D'],'只帶自己、接受或發表、同名不重複');
 eq(F.meets,[{sec:'intl',mode:0,title:'Fake talk',meet:'AUA 2026',year:'2026',place:'',src:'科會投稿狀況'}],'會議報告只帶已錄取的自己');
 F=B.fromShared({papers,subs,names:['王小明','小明'],email:'r3@example.com',items:[{sec:'journal',title:'fake a STUDY'},{sec:'intl',mode:0,title:'Fake talk'}]});
 eq([F.papers.map(x=>x.title),F.meets.length],[['Fake D'],0],'已經在表上的不再帶');
 eq(B.fromShared({papers,subs,names:['', ' '],email:'',items:[]}),{papers:[],meets:[]},'不知道我是誰就不帶')}
eq(B.calc(B.defaults()).total,0,'空表');
{const h=require('fs').readFileSync(require('path').join(__dirname,'..','study.html'),'utf8');eq(/學會報告要拍照/.test(h)&&/資料不全不計分/.test(h),true,'加分頁有學會報告拍照提醒')}
console.log('study-bonus-test: '+n+' 項通過');
