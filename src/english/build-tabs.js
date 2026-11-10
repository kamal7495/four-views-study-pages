// Adds the Courier game tab to the Better English page, starting from english-base.html.
var fs=require('fs'),path=require('path');
var src=fs.readFileSync(path.join(__dirname,'english-base.html'),'utf8');
src=require('../embed/embed.js')(src,{view:'courier',key:'town',label:'Town',afterTab:'tab-debug',
  json:path.join(__dirname,'courier.json'),heading:'Town',
  lead:'A cosy 3D game: you are the courier of Clearwater, where each resident is one habit of clear workplace English. Deliver letters, solve parcels, sort the post and write a status email. Walk with the arrow keys or WASD, or drag on a phone. It needs internet once to load its 3D engine. Built with the NthView Courier view.'});
fs.writeFileSync(path.resolve(__dirname,'..','..','better-english-in-four-views.html'),src);
console.log('wrote better-english-in-four-views.html',src.length,'bytes');
