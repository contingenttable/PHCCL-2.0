/* Two players side by side, from careerOf(). Pure. best = 'a' | 'b' | '' (level or not comparable). */
const show=v=>v===null||v===undefined?'–':String(v);
export function compareRows(a,b){
 const row=(label,f,{low=false,fmt=show}={})=>{const x=f(a),y=f(b),ok=x!=null&&y!=null&&x!==y;return{label,a:fmt(x,a),b:fmt(y,b),best:ok?((x>y)!==low?'a':'b'):''}};
 const bowls=c=>c.bowl.inns>0;
 return [row('Matches',c=>c.matches),row('Runs',c=>c.bat.runs),row('Highest score',c=>c.bat.inns?c.bat.hs:null,{fmt:(v,c)=>v==null?'–':v+(c.bat.hsNo?'*':'')}),row('Batting average',c=>c.bat.avg),row('Strike rate',c=>c.bat.sr),
  row('Fours',c=>c.bat.fours),row('Sixes',c=>c.bat.sixes),row('50s and 100s',c=>(c.bat.fifties||0)+(c.bat.hundreds||0)),
  row('Wickets',c=>c.bowl.wkts),row('Economy',c=>bowls(c)?c.bowl.econ:null,{low:true}),row('Bowling average',c=>bowls(c)?c.bowl.avg:null,{low:true}),
  row('Best bowling',c=>c.bowl.best?c.bowl.best.w*1000-c.bowl.best.r:null,{fmt:(v,c)=>v==null?'–':`${c.bowl.best.w}/${c.bowl.best.r}`})];
}
