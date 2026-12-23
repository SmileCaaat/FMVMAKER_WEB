// Derive lightweight editor stills from verified playback, never from student submissions.
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const {execFileSync}=require('node:child_process');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const qa=resolve('制作校验.local/bayfull');
const course=resolve('Project/bay-area-full');
const path=resolve(course,'project.fmvmaker.json');
const text=readFileSync(path,'utf8'),project=JSON.parse(text);
mkdirSync(resolve(course,'Assets/storyboard'),{recursive:true});
const frames={3:'review-lotus/macau',4:'screens/04-3',5:'review-lotus/route',6:'screens/06-5',8:'screens/08-1',12:'review-lotus/stage12',20:'review-lotus/stage20'};
const nodes=project.nodes.filter(n=>n.data.lesson?.voyage);
assert.equal(nodes.length,25);
for (const [i,n] of nodes.entries()){
  if(process.argv.includes('--refresh-only')&&![3,5,12,20].includes(i+1))continue;
  const source=resolve(qa,(frames[i+1]||'screens/'+String(i+1).padStart(2,'0'))+'.jpg');
  const out='Assets/storyboard/'+n.id+'.webp';
  execFileSync('ffmpeg',['-v','error','-i',source,'-vf','scale=480:270:flags=lanczos','-frames:v','1','-quality','88','-y',resolve(course,out)]);
  n.data.lesson.voyage.thumbnail=out;
}
assert.equal(text,readFileSync(path,'utf8'));
const data=JSON.stringify(project,null,2)+'\n';
if(text!==data)writeFileSync(path,data);
console.log(process.argv.includes('--refresh-only')?4:nodes.length,'previews ready');
