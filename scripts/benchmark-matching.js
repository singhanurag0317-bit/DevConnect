const {performance}=require('node:perf_hooks');
const {rankProjects}=require('../services/matchingService');
const skills=['react','node.js','mongodb','sql','java','python','css','git','typescript','docker'];
const developer={skills:['react','node.js','git','sql','css'],role:'Full stack',weeklyHours:12};
const percentile=(a,p)=>a[Math.ceil(a.length*p)-1];
for(const count of [100,1000,10000]){
    const projects=Array.from({length:count},(_,i)=>({
        title:'Synthetic project '+i,skills:Array.from({length:4},(_,j)=>skills[(i+j*3)%skills.length]),
        requiredRole:i%2?'Frontend':'Full stack',weeklyHours:2+i%20
    }));
    for(let i=0;i<3;i++)rankProjects(projects,developer);
    const times=[];
    for(let i=0;i<25;i++){
        const start=performance.now(),ranked=rankProjects(projects,developer);
        times.push(performance.now()-start);
        if(ranked.length!==count||ranked[0].match.score<ranked.at(-1).match.score)throw Error('Invalid rank output');
    }
    times.sort((a,b)=>a-b);
    console.log(JSON.stringify({candidates:count,samples:times.length,medianMs:+percentile(times,.5).toFixed(3),p95Ms:+percentile(times,.95).toFixed(3)}));
}
