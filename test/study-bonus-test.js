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
eq(B.calc(B.defaults()).total,0,'空表');
{const h=require('fs').readFileSync(require('path').join(__dirname,'..','study.html'),'utf8');eq(/學會報告要拍照/.test(h)&&/資料不全不計分/.test(h),true,'加分頁有學會報告拍照提醒')}
console.log('study-bonus-test: '+n+' 項通過');
