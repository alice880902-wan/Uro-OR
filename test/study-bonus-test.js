const B=require('../study-bonus.js');let n=0;const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b)){console.error('FAIL',m,a,b);process.exit(1)}n++};
const st=B.defaults();// 假分數，只測規則
st.pts.journal=[[4,2,1,1,1,1],[2,1,1,1,1,1]];st.pts.intl=[3,2,1];st.pts.other=[1,0.8,0.5];st.pts.local=[0.3,0.2,0.1,0.2,0.2];
st.items=[
 {sec:'journal',kind:0,cat:0,authors:2},          // 4/2=2
 {sec:'journal',kind:1,cat:1,authors:1},          // 1
 {sec:'journal',kind:0,cat:0,authors:1,dup:true}, // 0
 {sec:'intl',mode:0},                             // 3
 {sec:'intl',mode:0,half:true},                   // 1.5
 {sec:'other',mode:0,meet:'X',year:'2026'},{sec:'other',mode:1,meet:'X',year:'2026'}, // 同會議上限0.5
 {sec:'other',mode:0,meet:'Y',year:'2026'},{sec:'other',mode:0,meet:'Z',year:'2026'},{sec:'other',mode:0,meet:'W',year:'2026'}, // 0.5+0.5+0.5... 
 {sec:'local',mode:0,meet:'L',year:'2026'},{sec:'local',mode:0,meet:'L',year:'2026'}];
let r=B.calc(st);
eq(r.secs.journal.capped,3,'期刊');eq(r.secs.intl.capped,4.5,'國際');
eq(r.secs.other.capped,2,'其它國際每會議0.5：X,Y,Z,W 共2.0');
eq(r.secs.local.capped,0.4,'國內同會議上限0.4');
eq(r.total,9.9,'總分');
st.caps.other=1;r=B.calc(st);eq(r.secs.other.capped,1,'其它國際上限');
st.items.push({sec:'intl',mode:0});r=B.calc(st);eq(r.total,10,'總上限10');
eq(B.calc(B.defaults()).total,0,'空表');
console.log('study-bonus-test: '+n+' 項通過');
