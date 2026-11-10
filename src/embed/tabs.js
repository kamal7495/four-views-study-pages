// node tabs.js <name> "<lead>"  — adds a Sequence "Flow" tab to <name>-in-four-views.html from <name>-base.html and <name>/sequence.json.
var fs=require('fs'),path=require('path');
var name=process.argv[2],lead=process.argv[3];
var dir=path.join(__dirname,'..',name);
var src=fs.readFileSync(path.join(dir,name+'-base.html'),'utf8');
src=require('./embed.js')(src,{view:'sequence',key:'flow',label:'Flow',afterTab:'tab-build',json:path.join(dir,'sequence.json'),heading:'Flow',lead:lead});
var out=path.resolve(__dirname,'..','..',name+'-in-four-views.html');
fs.writeFileSync(out,src);console.log('wrote',out,src.length,'bytes');
